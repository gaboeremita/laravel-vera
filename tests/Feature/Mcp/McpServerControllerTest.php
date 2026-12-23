<?php

use App\Exceptions\McpServerFailed;
use App\Models\Mcp\McpServer;
use App\Models\User;
use App\Services\Mcp\McpClient;
use App\Services\Mcp\McpClientFactory;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;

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
