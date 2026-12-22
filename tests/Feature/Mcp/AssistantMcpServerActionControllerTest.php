<?php

use App\Models\Mcp\McpServer;
use App\Models\User;
use App\Services\AgentLoop\Tools\McpTool;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Laravel\Mcp\Client;
use Laravel\Mcp\Client\Primitives\Tool;
use Laravel\Mcp\Client\Schema\ToolResult;

uses(RefreshDatabase::class);

beforeEach(function () {
    [$this->user, $this->assistant, $this->server] = connectableAssistant();
    $this->server->assistantMcpServers()->create(['assistant_id' => $this->assistant->id, 'remote_id' => '7', 'token' => 'assistant-token']);
    $this->answerUrl = route('assistants.mcp-servers.actions.answer', ['assistant' => $this->assistant->id, 'mcpServer' => $this->server->id, 'action' => '12']);
    Http::preventStrayRequests();
});

it('sends the decision to the server and says how it went', function (bool $accept, string $decision, array $outcome, ?string $line) {
    $action = ['id' => '12', 'version' => '31', 'reason' => 'Raise the price', 'error' => null, ...$outcome];
    Http::fake(["fake-mcp.test/admin/assistants/7/actions/12/{$decision}" => Http::response($action)]);

    $this->actingAs($this->user)->postJson($this->answerUrl, ['accept' => $accept, 'version' => '30'])
        ->assertExactJson(['action' => $action, 'line' => $line]);

    Http::assertSent(fn (Request $request) => $request->hasHeader('Authorization', 'Bearer client-token') && $request['version'] === '30');
})->with([
    'approved and done' => [true, 'approve', ['status' => 'done'], '[You approve "Raise the price": the change is done]'],
    'approved and failed' => [true, 'approve', ['status' => 'failed', 'error' => 'permission denied'], '[You approve "Raise the price", but it failed and everything stays as it was: permission denied]'],
    'approved too late' => [true, 'approve', ['status' => 'outdated'], null],
    'denied' => [false, 'deny', ['status' => 'denied'], '[You deny "Raise the price": everything stays as it was]'],
]);

it("keeps another user from deciding on the assistant's actions", function () {
    $this->actingAs(User::factory()->create())->postJson($this->answerUrl, ['accept' => true, 'version' => '30'])->assertNotFound();

    Http::assertNothingSent();
});

it('names the action a tool result says waits for approval on a server that manages its assistants', function (?array $meta, array $capabilities, array $named) {
    $server = new McpServer(['name' => 'Adventure Works', 'capabilities' => $capabilities]);
    $server->id = 3;
    $client = Mockery::mock(Client::class);
    $client->shouldReceive('callTool')->with('request_change', ['sql' => 'DELETE'])->andReturn(new ToolResult([['type' => 'text', 'text' => 'Waiting']], false, meta: $meta));

    $tool = new McpTool($client, $server, Tool::from(null, ['name' => 'request_change']));

    expect($tool->handle(['sql' => 'DELETE']))->toBe(['result' => 'Waiting', ...$named]);
})->with([
    'an action' => [['approval/actionId' => '12'], ['extensions' => ['vera/assistant-administration' => ['path' => '/admin']]], ['mcpAction' => ['id' => '12', 'mcpServerId' => 3]]],
    'no action' => [null, ['extensions' => ['vera/assistant-administration' => ['path' => '/admin']]], []],
    'a server without approvals' => [['approval/actionId' => '12'], ['tools' => []], []],
]);

it('gives a table a tool returns an id for charts to name it, except in programs', function () {
    $table = '{"columns":["month","sales"],"rows":[{"month":"Jan","sales":"10.5"}],"truncated":false}';
    $client = Mockery::mock(Client::class);
    $client->shouldReceive('callTool')->andReturn(new ToolResult([['type' => 'text', 'text' => $table]], false));

    $tool = new McpTool($client, new McpServer(['name' => 'Adventure Works']), Tool::from(null, ['name' => 'run_query']));
    $result = $tool->handle([]);

    expect($result['resultId'])->toBeString()->not->toBeEmpty()
        ->and($result['result'])->toBe($table)
        ->and($tool->forPrograms()->handle([]))->toBe(['result' => $table]);
});
