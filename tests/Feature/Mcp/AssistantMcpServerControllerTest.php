<?php

use App\Models\Assistants\Assistant;
use App\Models\Mcp\AssistantMcpServer;
use App\Models\Mcp\McpServer;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;

uses(RefreshDatabase::class);

function connectableAssistant(): array
{
    $user = User::factory()->create();
    $assistant = Assistant::factory()->create(['name' => 'Clara']);
    $user->assistants()->attach($assistant);

    return [$user, $assistant, McpServer::factory()->for($user)->create(['url' => 'https://fake-mcp.test/', 'token' => 'client-token'])];
}

it('creates the assistant on the server and keeps its token encrypted', function () {
    [$user, $assistant, $server] = connectableAssistant();
    Http::fake(['fake-mcp.test/admin/assistants' => Http::response(['id' => 7, 'name' => 'Clara', 'token' => 'assistant-token'], 201)]);

    $this->actingAs($user)->putJson(route('assistants.mcp-servers.update', ['assistant' => $assistant->id, 'mcpServer' => $server->id]))->assertSuccessful();

    Http::assertSent(fn (Request $request) => $request->hasHeader('Authorization', 'Bearer client-token') && $request['name'] === 'Clara');
    expect(AssistantMcpServer::sole())->remote_id->toBe('7')->token->toBe('assistant-token')
        ->and(DB::table('assistant_mcp_server')->value('token'))->not->toBe('assistant-token');
    $this->getJson(route('assistants.mcp-servers.index', ['assistant' => $assistant->id]))->assertExactJson([$server->id]);
});

it('connects nothing when the server refuses', function () {
    [$user, $assistant, $server] = connectableAssistant();
    Http::fake(['fake-mcp.test/*' => Http::response(['message' => 'The client token is not valid'], 401)]);

    $this->actingAs($user)->putJson(route('assistants.mcp-servers.update', ['assistant' => $assistant->id, 'mcpServer' => $server->id]))
        ->assertStatus(502)->assertJsonPath('message', fn (string $message) => str_contains($message, 'The client token is not valid'));

    expect(AssistantMcpServer::count())->toBe(0);
});
