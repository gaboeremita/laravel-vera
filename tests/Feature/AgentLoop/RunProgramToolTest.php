<?php

use App\Contracts\AgentTool;
use App\Models\Assistants\Assistant;
use App\Models\Conversations\Conversation;
use App\Models\Mcp\McpServer;
use App\Models\User;
use App\Prompts\Programs\RunDataProgramToolPrompt;
use App\Prompts\Programs\RunProgramToolPrompt;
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
    $tool = new RunProgramTool(app(ProgramRunner::class), $own, [], [], new RunProgramToolPrompt([]));

    expect($tool->handle(['code' => "result = int(earlier_result(result_id='own123').sales.sum())"])['result'])->toBe('42')
        ->and($tool->handle(['code' => "result = earlier_result(result_id='other1')"])['error'])->toContain('No result has the resultId "other1"');
});

it('keeps what a program defined for the next one, and for no other agent', function () {
    [$first, $second] = Conversation::factory()->count(2)->create()->map(fn (Conversation $conversation) => new RunProgramTool(app(ProgramRunner::class), $conversation, [], [], new RunProgramToolPrompt([])));

    $first->handle(['code' => "sales = 40\nresult = sales\nprint(missing)"]);

    expect($first->handle(['code' => 'print(sales + 2)'])['printed'])->toBe("42\n")
        ->and($second->handle(['code' => 'print(sales)'])['error'])->toContain("name 'sales' is not defined", RunProgramToolPrompt::NOTHING_DEFINED);
});

it('starts again after a program had to be stopped', function () {
    config(['agent.program_timeout' => 1]);
    $tool = new RunProgramTool(app(ProgramRunner::class), Conversation::factory()->create(), [], [], new RunProgramToolPrompt([]));

    expect($tool->handle(['code' => 'while True: pass'])['error'])->toContain('stopped after 1 seconds', RunProgramToolPrompt::NOTHING_DEFINED)
        ->and($tool->handle(['code' => 'result = 42'])['result'])->toBe('42');
});

it('shows the model the first rows of a long table and keeps all of them', function () {
    config(['agent.shown_table' => 20]);
    $scenario = assistantWithData('Nothing.');

    $result = resultOfProgram($this, $scenario, "result = pd.DataFrame({'area': ['North', 'South', 'West'], 'sales': [30, 10, 20]})");

    $toolMessage = collect(Http::recorded(fn (Request $request) => str_contains($request->url(), 'fake-llm.test'))->last()[0]['messages'])->last();
    expect(json_decode($toolMessage['content'], true)['result'])->toBe("area,sales\nNorth,30\n\nThese are the first 1 of 3 rows. A program can load all of them by the resultId.")
        ->and(json_decode($result['result'], true)['rows'])->toHaveCount(3);
});

it('tells an agent that works in programs when one made a single call', function (string $code, bool $isTold) {
    $table = json_encode(['columns' => ['sales'], 'rows' => [['sales' => '30']]]);
    $conversation = Conversation::factory()->create();
    $conversation->messages()->create(['role' => 'tool_call', 'tool_calls' => [['id' => 'call_1', 'name' => 'office__read_page', 'arguments' => [], 'result' => ['resultId' => 'own123', 'result' => $table], 'error' => null]]]);
    $tool = new RunProgramTool(app(ProgramRunner::class), $conversation, [], [], new RunDataProgramToolPrompt([]));

    expect($tool->handle(['code' => $code])['note'] ?? null)->toBe($isTold ? RunDataProgramToolPrompt::ONE_CALL : null);
})->with([
    'one call' => ["print(earlier_result(result_id='own123'))", true],
    'two calls' => ["print(earlier_result(result_id='own123'), earlier_result(result_id='own123'))", false],
    'only a calculation' => ['print(40 + 2)', false],
]);

it('lists the tables a program made or changed, and the ones it used when it failed', function () {
    $tool = new RunProgramTool(app(ProgramRunner::class), Conversation::factory()->create(), [], [], new RunProgramToolPrompt([]));

    expect($tool->handle(['code' => "sales = pd.DataFrame({'area': ['North'], 'amount': [30]})\nnp = 5"])['tables'])->toContain('sales: 1 rows, columns area, amount', 'np is what it was at the start again')
        ->and($tool->handle(['code' => 'print(np.sum([1, 2]))']))->printed->toBe("3\n")->not->toHaveKey('tables')
        ->and($tool->handle(['code' => "sales['share'] = 1"])['tables'])->toBe('sales: 1 rows, columns area, amount, share')
        ->and($tool->handle(['code' => "print(sales['total'])"])['tables'])->toBe('sales: 1 rows, columns area, amount, share');
});

it('cuts a long print and keeps the rest of the program', function () {
    config(['agent.program_output' => 20]);
    $tool = new RunProgramTool(app(ProgramRunner::class), Conversation::factory()->create(), [], [], new RunProgramToolPrompt([]));

    expect($tool->handle(['code' => "for number in range(20): print(number)\nresult = 42"]))->result->toBe('42')->printed->toStartWith("0\n1\n2\n")->toContain('31 more characters were cut');
});

it('shares only a program that runs from an empty memory, and runs it before the others', function () {
    $conversation = Conversation::factory()->create();
    $tool = fn (array $shared = []) => new RunProgramTool(app(ProgramRunner::class), $conversation, [], [], new RunProgramToolPrompt([]), $shared, canShare: true);
    $lead = $tool();
    $lead->handle(['code' => 'rate = 2']);

    expect($lead->handle(['code' => 'sales = 20 * rate', 'share' => true])['error'])->toContain("name 'rate' is not defined")
        ->and($lead->handle(['code' => 'sales = 40', 'share' => true])['error'])->toContain('without printing')
        ->and($lead->handle($program = ['code' => "sales = 40\nprint(sales)", 'share' => true])['note'])->toBe(RunProgramToolPrompt::SHARED)
        ->and($tool([['arguments' => $program]])->handle(['code' => 'print(sales + 2)'])['printed'])->toBe("42\n");
});

it('records what a program asked for and how it went, with what the shared programs before it asked for', function () {
    $table = json_encode(['columns' => ['sales'], 'rows' => [['sales' => '30'], ['sales' => '12']]]);
    $conversation = Conversation::factory()->create();
    $conversation->messages()->create(['role' => 'tool_call', 'tool_calls' => [['id' => 'call_1', 'name' => 'office__read_page', 'arguments' => [], 'result' => ['resultId' => 'own123', 'result' => $table], 'error' => null]]]);
    $shared = [['arguments' => ['code' => "sales = earlier_result(result_id='own123')"]]];
    $tool = new RunProgramTool(app(ProgramRunner::class), $conversation, [], [], new RunProgramToolPrompt([]), $shared);
    $loaded = ['function' => 'earlier_result', 'arguments' => ['result_id' => 'own123'], 'rows' => 2];

    expect($tool->handle(['code' => "earlier_result(result_id='gone12')"]))->not->toHaveKey('resultId')
        ->dataTrail->toBe(['startsEmpty' => true, 'requests' => [$loaded, ['function' => 'earlier_result', 'arguments' => ['result_id' => 'gone12'], 'error' => 'No result has the resultId "gone12", or it only printed text.']]])
        ->and($tool->handle(['code' => 'print(len(sales))']))->toHaveKey('resultId')
        ->dataTrail->toBe(['startsEmpty' => false, 'requests' => []]);
});

it('gives a program only the tools that read', function () {
    expect(resultOfProgram($this, assistantWithData('Sent.'), "office__send_page(page='sales')")['error'])->toContain("name 'office__send_page' is not defined");

    Http::assertNotSent(fn (Request $request) => ($request->data()['method'] ?? null) === 'tools/call');
});

it('tells the assistant what the source says about the tables a program loaded', function () {
    $scenario = assistantWithData(json_encode(['columns' => ['month', 'orders'], 'rows' => [['month' => '2026-04', 'orders' => '30']], 'rowCount' => 1, 'truncated' => false, 'recordsTo' => '2026-04-12', 'note' => 'Ask again for the total.', 'sql' => 'SELECT 1']));

    $result = resultOfProgram($this, $scenario, "first = office__read_page(page='2025')\nagain = office__read_page(page='2025')\nsecond = office__read_page(page='2026')\nresult = first");

    $remarks = ['columns' => 'month, orders', 'recordsTo' => '2026-04-12', 'note' => 'Ask again for the total.'];
    expect($result['about'])->toBe([['request' => ['page' => '2025'], ...$remarks], ['request' => ['page' => '2026'], ...$remarks]]);
});

it('asks a tool only for what it understands', function (array $schema, string $code, string $printed) {
    $tool = Mockery::mock(AgentTool::class, ['name' => 'sales', 'parameters' => ['type' => 'object', ...$schema], 'timeoutSeconds' => 5, 'retryAttempts' => 1]);
    $tool->allows('handle')->andReturnUsing(fn (array $arguments): array => ['result' => http_build_query($arguments)]);

    $ending = app(ProgramRunner::class)->run("try:\n    print({$code})\nexcept Exception as error:\n    print(error)", [$tool]);

    expect($ending['printed'])->toBe("{$printed}\n");
})->with([
    'a name Python reserves' => [['properties' => ['from' => [], 'to' => []]], "sales(from_='May', to='June')", 'from=May&to=June'],
    'a name that ends that way itself' => [['properties' => ['from_' => []]], "sales(from_='May')", 'from_=May'],
    'a name it lacks' => [['properties' => ['from' => [], 'to' => []]], "sales(start='May', to='June')", 'sales has no argument start. Its arguments are: from, to.'],
    'the same argument twice' => [['properties' => ['from' => []]], "sales(from_='May', **{'from': 'June'})", 'sales has no argument from_. Its arguments are: from.'],
    'a tool that allows others' => [['properties' => ['from' => []], 'additionalProperties' => true], "sales(region='North')", 'region=North'],
    'a tool that lists none' => [['properties' => new stdClass], "sales(region='North')", 'region=North'],
]);

it('stops a program from calculating with rows cut off', function () {
    $scenario = assistantWithData(json_encode(['columns' => ['sales'], 'rows' => [['sales' => '30']], 'rowCount' => 500, 'truncated' => true]));

    expect(resultOfProgram($this, $scenario, 'result = office__read_page()')['error'])->toContain('only the first 1 of 500 rows');
});

it('reports what went wrong in a program', function (string $code, array $config, string $problem) {
    config($config);

    expect((new RunProgramTool(app(ProgramRunner::class), Conversation::factory()->create(), [], [], new RunProgramToolPrompt([])))->handle(['code' => $code])['error'])->toContain($problem);
})->with([
    'a mistake' => ["total = 1\nprint(totl)", [], "line 2, in <module>\n    print(totl)"],
    'a column that pandas reads as its own' => ["sales = pd.DataFrame({'product': ['Cream']})\nprint(sales[sales.product == 'Cream'])", [], 'Write sales["product"]'],
    'nothing returned' => ['total = 1', [], 'without printing anything, setting result or making a table'],
    'too much returned' => ["result = 'x' * 50", ['agent.program_output' => 20], 'result has 52 characters, and 20 fit'],
    'too slow' => ['while True: pass', ['agent.program_timeout' => 1], 'stopped after 1 seconds'],
    'too much memory' => ["data = []\nwhile True: data.append(bytearray(50_000_000))", ['agent.program_memory' => 256], 'more than 256 MB of memory'],
    'the network' => ["import socket\nsocket.create_connection(('1.1.1.1', 80), 2)", [], 'Network is unreachable'],
    'the disk' => ["open('/app/runner.py', 'w')", [], 'Read-only file system'],
]);
