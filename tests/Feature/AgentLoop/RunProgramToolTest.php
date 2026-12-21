<?php

use App\Models\Assistants\Assistant;
use App\Models\Conversations\Conversation;
use App\Models\Mcp\McpServer;
use App\Models\User;
use App\Services\AgentLoop\Tools\RunProgramTool;
use App\Services\Programs\ProgramRunner;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Process;

uses(RefreshDatabase::class);

beforeEach(function () {
    if (Process::run([config('agent.docker_binary'), 'image', 'inspect', 'vera-python'])->failed()) {
        $this->markTestSkipped('Needs the vera-python image: docker build -t vera-python resources/python');
    }
});

/**
 * An assistant whose server has a tool that reads and one that sends, both
 * answering with the text given.
 *
 * @return array{0: User, 1: Assistant, 2: Conversation}
 */
function assistantWithData(string $answer): array
{
    [$user, $assistant, $conversation] = setUpAgentAssistant();
    $server = McpServer::factory()->for($user)->create(['name' => 'Office', 'url' => 'https://fake-mcp.test/mcp', 'capabilities' => ['tools' => []]]);
    $server->assistantMcpServers()->create(['assistant_id' => $assistant->id])->tools()->createMany([['name' => 'read_page'], ['name' => 'send_page']]);
    Http::fake([$server->url => fn (Request $request) => $request['method'] === 'tools/call'
        ? Http::response(['jsonrpc' => '2.0', 'id' => $request['id'], 'result' => ['content' => [['type' => 'text', 'text' => $answer]]]])
        : null]);
    fakeMcpServer($server->url, ['tools' => []], ['read_page', 'send_page'], readOnlyToolNames: ['read_page']);

    return [$user, $assistant, $conversation];
}

function resultOfProgram($test, array $scenario, string $code): array
{
    [$user, $assistant, $conversation] = $scenario;
    fakeTurn(toolCallResponse('call_1', 'run_program', ['code' => $code]), finalAnswerResponse('Done.'));

    $test->actingAs($user)->postJson(route('conversations.sendMessage', ['assistant' => $assistant->id, 'conversation' => $conversation->id]), ['message' => ['content' => 'Compare the areas.']])->assertSuccessful();

    return $conversation->messages()->where('role', 'tool_call')->sole()->tool_calls[0]['result'];
}

it('calculates with the table a tool returns to the program', function () {
    $scenario = assistantWithData(json_encode(['columns' => ['area', 'sales'], 'rows' => [['area' => 'North', 'sales' => '30.5'], ['area' => 'South', 'sales' => '10']], 'truncated' => false]));

    $result = resultOfProgram($this, $scenario, "sales = office__read_page(page='sales')\nresult = sales.assign(share=sales.sales / sales.sales.sum())[['area', 'share']].round(2)");

    expect($result)->toHaveKey('resultId')
        ->and(json_decode($result['result'], true))->toBe(['columns' => ['area', 'share'], 'rows' => [['area' => 'North', 'share' => 0.75], ['area' => 'South', 'share' => 0.25]]]);
});

it('gives a program the tables of its own conversation only', function () {
    $table = json_encode(['columns' => ['sales'], 'rows' => [['sales' => '30'], ['sales' => '12']]]);
    [$own, $other] = Conversation::factory()->count(2)->create();
    foreach (['own123' => $own, 'other1' => $other] as $resultId => $conversation) {
        $conversation->messages()->create(['role' => 'tool_call', 'tool_calls' => [['id' => 'call_1', 'name' => 'office__read_page', 'arguments' => [], 'result' => ['resultId' => $resultId, 'result' => $table], 'error' => null]]]);
    }
    $tool = new RunProgramTool(app(ProgramRunner::class), $own, []);

    expect($tool->handle(['code' => "result = int(earlier_result(result_id='own123').sales.sum())"])['result'])->toBe('42')
        ->and($tool->handle(['code' => "result = earlier_result(result_id='other1')"])['error'])->toContain('No result has the resultId "other1"');
});

it('gives a program only the tools that read', function () {
    expect(resultOfProgram($this, assistantWithData('Sent.'), "office__send_page(page='sales')")['error'])->toContain("name 'office__send_page' is not defined");

    Http::assertNotSent(fn (Request $request) => ($request->data()['method'] ?? null) === 'tools/call');
});

it('stops a program from calculating with rows cut off', function () {
    $scenario = assistantWithData(json_encode(['columns' => ['sales'], 'rows' => [['sales' => '30']], 'rowCount' => 500, 'truncated' => true]));

    expect(resultOfProgram($this, $scenario, 'result = office__read_page()')['error'])->toContain('only the first 1 of 500 rows');
});

it('reports what went wrong in a program', function (string $code, array $config, string $problem) {
    config($config);

    expect((new RunProgramTool(app(ProgramRunner::class), Conversation::factory()->create(), []))->handle(['code' => $code])['error'])->toContain($problem);
})->with([
    'a mistake' => ["total = 1\nprint(totl)", [], "line 2, in <module>\n    print(totl)"],
    'nothing returned' => ['total = 1', [], 'without printing anything or setting result'],
    'too much returned' => ["print('x' * 50)", ['agent.program_output' => 20], 'returned 51 characters, and 20 fit'],
    'too slow' => ['while True: pass', ['agent.program_timeout' => 1], 'stopped after 1 seconds'],
    'too much memory' => ["data = []\nwhile True: data.append(bytearray(50_000_000))", ['agent.program_memory' => 256], 'more than 256 MB of memory'],
    'the network' => ["import socket\nsocket.create_connection(('1.1.1.1', 80), 2)", [], 'Network is unreachable'],
    'the disk' => ["open('/app/runner.py', 'w')", [], 'Read-only file system'],
]);
