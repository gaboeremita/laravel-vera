<?php

use App\Models\Assistants\Assistant;
use App\Models\Conversations\Conversation;
use App\Models\Mcp\McpServer;
use App\Models\User;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;

uses(LazilyRefreshDatabase::class);

/**
 * @return array{0: User, 1: Assistant, 2: Conversation}
 */
function agentWithServer(string $name): array
{
    [$user, $assistant, $conversation] = setUpAgentAssistant();
    connectServer($user, $assistant, $name);

    return [$user, $assistant, $conversation];
}

function connectServer(User $user, Assistant $assistant, string $name): McpServer
{
    $server = McpServer::factory()->for($user)->create(['name' => $name, 'url' => "https://{$name}.test/mcp", 'capabilities' => ['tools' => []]]);
    $server->assistantMcpServers()->create(['assistant_id' => $assistant->id])->tools()->create(['name' => 'read_page']);

    return $server;
}

it('answers without a server that fails to list its tools, and tells the assistant', function () {
    [$user, $assistant, $conversation] = agentWithServer('broken');
    connectServer($user, $assistant, 'working');
    Http::fake(['https://broken.test/mcp' => fn (Request $request) => $request['method'] === 'tools/list' ? Http::response('Out of order', 500) : null]);
    fakeMcpServer('https://broken.test/mcp', ['tools' => []], ['read_page']);
    fakeMcpServer('https://working.test/mcp', ['tools' => []], ['read_page']);
    fakeTurn(finalAnswerResponse('Hi.'));

    $this->actingAs($user)->postJson(route('conversations.sendMessage', ['assistant' => $assistant->id, 'conversation' => $conversation->id]), ['message' => ['content' => 'Hello']])
        ->assertOk()->assertJsonPath('content', 'Hi.');

    $request = collect(Http::recorded(fn (Request $request) => str_contains($request->url(), 'fake-llm.test')))->sole()[0];
    expect(collect($request['tools'])->pluck('function.name')->all())->toContain('working__read_page')->not->toContain('broken__read_page')
        ->and(json_encode($request['messages']))->toContain('broken could not be reached');
});

it('gives the assistant the structured data of a result', function (array $content, array $expected) {
    [$user, $assistant, $conversation] = agentWithServer('office');
    Http::fake(['https://office.test/mcp' => fn (Request $request) => $request['method'] === 'tools/call'
        ? Http::response(['jsonrpc' => '2.0', 'id' => $request['id'], 'result' => ['content' => $content, 'structuredContent' => ['open' => 'daily']]])
        : null]);
    fakeMcpServer('https://office.test/mcp', ['tools' => []], ['read_page']);
    fakeTurn(toolCallResponse('call_1', 'office__read_page', []), finalAnswerResponse('Daily.'));

    $this->actingAs($user)->postJson(route('conversations.sendMessage', ['assistant' => $assistant->id, 'conversation' => $conversation->id]), ['message' => ['content' => 'When is it open?']])->assertOk();

    expect(array_diff_key($conversation->messages()->where('role', 'tool_call')->sole()->tool_calls[0]['result'], ['resultId' => null]))->toBe($expected);
})->with([
    'without a text' => [[], ['result' => '{"open":"daily"}']],
    'repeated as text' => [[['type' => 'text', 'text' => '{"open": "daily"}']], ['result' => '{"open":"daily"}']],
    'with a text of its own' => [[['type' => 'text', 'text' => 'Closed on holidays.']], ['result' => '{"open":"daily"}', 'text' => 'Closed on holidays.']],
]);
