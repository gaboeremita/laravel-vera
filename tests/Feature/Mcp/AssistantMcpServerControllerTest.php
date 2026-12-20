<?php

use App\Models\Mcp\AssistantMcpServer;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;

uses(RefreshDatabase::class);

it('creates the assistant on the server with its roles and keeps its token encrypted', function () {
    [$user, $assistant, $server] = connectableAssistant();
    Http::fake([
        'fake-mcp.test/admin/assistants' => Http::response(['id' => 7, 'name' => 'Clara', 'token' => 'assistant-token'], 201),
        'fake-mcp.test/admin/assistants/7/roles' => Http::response([['id' => '2', 'name' => 'Analyst']]),
    ]);

    $this->actingAs($user)->putJson(route('assistants.mcp-servers.update', ['assistant' => $assistant->id, 'mcpServer' => $server->id]), ['roleIds' => ['2']])->assertSuccessful();

    Http::assertSent(fn (Request $request) => $request->method() === 'POST' && $request->hasHeader('Authorization', 'Bearer client-token') && $request['name'] === 'Clara');
    Http::assertSent(fn (Request $request) => $request->method() === 'PUT' && $request['roleIds'] === ['2']);
    expect(AssistantMcpServer::sole())->remote_id->toBe('7')->token->toBe('assistant-token')
        ->and(DB::table('assistant_mcp_server')->value('token'))->not->toBe('assistant-token');
    $this->getJson(route('assistants.mcp-servers.index', ['assistant' => $assistant->id]))->assertExactJson([$server->id]);
});

it('connects nothing when the server refuses', function () {
    [$user, $assistant, $server] = connectableAssistant();
    Http::fake(['fake-mcp.test/*' => Http::response(['message' => 'The client token is not valid'], 401)]);

    $this->actingAs($user)->putJson(route('assistants.mcp-servers.update', ['assistant' => $assistant->id, 'mcpServer' => $server->id]), ['roleIds' => ['2']])
        ->assertStatus(502)->assertJsonPath('message', fn (string $message) => str_contains($message, 'The client token is not valid'));

    expect(AssistantMcpServer::count())->toBe(0);
});

it('refuses to connect the assistant without a role', function () {
    [$user, $assistant, $server] = connectableAssistant();
    Http::preventStrayRequests();

    $this->actingAs($user)->putJson(route('assistants.mcp-servers.update', ['assistant' => $assistant->id, 'mcpServer' => $server->id]), ['roleIds' => []])
        ->assertUnprocessable()->assertJsonValidationErrors('roleIds');

    expect(AssistantMcpServer::count())->toBe(0);
});

it('revokes the assistant on the server and keeps nothing when its roles are refused', function () {
    [$user, $assistant, $server] = connectableAssistant();
    Http::fake([
        'fake-mcp.test/admin/assistants' => Http::response(['id' => 7, 'name' => 'Clara', 'token' => 'assistant-token'], 201),
        'fake-mcp.test/admin/assistants/7/roles' => Http::response(['message' => 'Unknown roles: 99'], 400),
        'fake-mcp.test/admin/assistants/7' => Http::response([], 204),
    ]);

    $this->actingAs($user)->putJson(route('assistants.mcp-servers.update', ['assistant' => $assistant->id, 'mcpServer' => $server->id]), ['roleIds' => ['99']])
        ->assertStatus(502);

    Http::assertSent(fn (Request $request) => $request->method() === 'DELETE' && str_ends_with($request->url(), '/admin/assistants/7'));
    expect(AssistantMcpServer::count())->toBe(0);
});

it("keeps another user's assistant's roles on the server private", function () {
    [, $assistant, $server] = connectableAssistant();
    $server->assistantMcpServers()->create(['assistant_id' => $assistant->id, 'remote_id' => '7', 'token' => 'assistant-token']);
    Http::preventStrayRequests();

    $this->actingAs(User::factory()->create())
        ->getJson(route('assistants.mcp-servers.show', ['assistant' => $assistant->id, 'mcpServer' => $server->id]))
        ->assertNotFound();
});

it("asks the server for one group of a role's permissions with its saved token", function () {
    [$user, , $server] = connectableAssistant();
    $contents = ['groups' => [['name' => 'customer', 'groups' => [], 'permissions' => [['name' => 'read']]]], 'permissions' => []];
    Http::preventStrayRequests();
    Http::fake(['fake-mcp.test/admin/roles/2/permissions*' => Http::response($contents)]);

    $this->actingAs($user)
        ->postJson(route('mcp-servers.roles.permissions.load', ['role' => '2']), ['mcpServerId' => $server->id, 'group' => 'operational/sales'])
        ->assertExactJson($contents);

    Http::assertSent(fn (Request $request) => $request->hasHeader('Authorization', 'Bearer client-token') && $request['group'] === 'operational/sales');
});
