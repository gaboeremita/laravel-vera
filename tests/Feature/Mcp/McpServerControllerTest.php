<?php

use App\Exceptions\McpServerFailed;
use App\Models\Mcp\McpServer;
use App\Models\User;
use App\Services\Mcp\McpClient;
use App\Services\Mcp\McpClientFactory;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;

uses(RefreshDatabase::class);

it('stores the token encrypted and never sends it back', function () {
    $user = User::factory()->create();
    fakeMcpServer('http://localhost:3000/mcp', ['tools' => []]);

    $this->actingAs($user)->postJson(route('mcp-servers.store'), [
        'name' => 'Adventure Works',
        'url' => 'http://localhost:3000/mcp',
        'token' => 'client-token',
    ])->assertCreated()->assertJsonMissingPath('token')->assertJsonPath('has_token', true)->assertJsonPath('offers', ['tools']);

    $this->getJson(route('mcp-servers.index'))->assertJsonMissingPath('0.token')->assertJsonPath('0.has_token', true);

    expect(DB::table('mcp_servers')->value('token'))->not->toBe('client-token')
        ->and(McpServer::sole()->token)->toBe('client-token');
});

it("keeps a user out of another user's servers", function () {
    $server = McpServer::factory()->create();
    $this->actingAs(User::factory()->create());

    $this->getJson(route('mcp-servers.index'))->assertExactJson([]);
    $this->patchJson(route('mcp-servers.update', ['mcpServer' => $server->id]), ['name' => 'Taken'])->assertNotFound();
    $this->deleteJson(route('mcp-servers.destroy', ['mcpServer' => $server->id]))->assertNotFound();

    expect($server->fresh()->name)->not->toBe('Taken');
});

it('stops reading an answer that is larger than allowed', function () {
    config(['agent.mcp_result_size' => 1]);
    $server = McpServer::factory()->make(['url' => 'http://localhost:3000/mcp']);
    fakeMcpServer($server->url, ['tools' => []], [str_repeat('x', 2 * 1024 * 1024)]);

    app(McpClientFactory::class)->ask($server, null, fn (McpClient $client) => $client->tools());
})->throws(McpServerFailed::class, 'The answer is larger than 1 MB');

it('leaves the tokens behind when the URL moves to another host, and disconnects the assistants', function (string $url) {
    [$user, $assistant, $server] = connectableAssistant();
    $server->assistantMcpServers()->create(['assistant_id' => $assistant->id, 'remote_id' => '7', 'token' => 'assistant-token']);
    fakeMcpServer($url, ['tools' => []]);
    Http::fake(['https://fake-mcp.test/admin/assistants/7' => Http::response([], 500)]);

    $this->actingAs($user)->postJson(route('mcp-servers.capabilities.load'), ['mcpServerId' => $server->id, 'url' => $url])->assertOk();
    $this->patchJson(route('mcp-servers.update', ['mcpServer' => $server->id]), ['url' => $url])->assertOk()->assertJsonPath('has_token', false);

    Http::assertNotSent(fn (Request $request) => $request->url() === $url && $request->hasHeader('Authorization'));
    Http::assertSent(fn (Request $request) => $request->method() === 'DELETE' && $request->url() === 'https://fake-mcp.test/admin/assistants/7');
    expect($server->assistantMcpServers()->count())->toBe(0);
})->with(['another host' => 'https://other.test/mcp', 'another port' => 'https://fake-mcp.test:8443/mcp', 'without encryption' => 'http://fake-mcp.test/mcp']);

it('keeps the token and the assistants when the URL stays on its host', function () {
    [$user, $assistant, $server] = connectableAssistant();
    $server->assistantMcpServers()->create(['assistant_id' => $assistant->id, 'remote_id' => '7', 'token' => 'assistant-token']);
    fakeMcpServer('https://fake-mcp.test/v2/mcp', ['tools' => []]);

    $this->actingAs($user)->patchJson(route('mcp-servers.update', ['mcpServer' => $server->id]), ['url' => 'https://fake-mcp.test:443/v2/mcp'])->assertOk();

    expect($server->fresh()->token)->toBe('client-token')
        ->and($server->assistantMcpServers()->count())->toBe(1);
});

it('refuses a name whose tools would be named like those of another server', function (string $name, bool $isFree) {
    $user = User::factory()->create();
    McpServer::factory()->for($user)->create(['name' => 'Sales Ops']);
    fakeMcpServer('https://other.test/mcp', ['tools' => []]);

    $response = $this->actingAs($user)->postJson(route('mcp-servers.store'), ['name' => $name, 'url' => 'https://other.test/mcp']);

    $isFree ? $response->assertCreated() : $response->assertUnprocessable()->assertJsonValidationErrors('name');
})->with([['Sales-Ops', false], ['sales ops', false], ['!!!', false], ['Sales', true]]);

it('lets a server keep its name', function () {
    $server = McpServer::factory()->create(['name' => 'Sales Ops']);
    fakeMcpServer($server->url, ['tools' => []]);

    $this->actingAs($server->user)->patchJson(route('mcp-servers.update', ['mcpServer' => $server->id]), ['name' => 'Sales-Ops'])->assertOk();
});
