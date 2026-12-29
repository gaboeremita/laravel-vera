<?php

use App\Models\Assistants\Assistant;
use App\Models\Assistants\Tool;
use App\Models\Mcp\McpServer;
use App\Models\User;
use App\Services\AgentLoop\ToolCatalog;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;

uses(RefreshDatabase::class);

function llmToolNames(): array
{
    $request = Http::recorded(fn ($request) => str_contains($request->url(), 'fake-llm.test'))->first()[0];

    return collect($request['tools'] ?? [])->pluck('function.name')->all();
}

it('saves the tools picked for an assistant and leaves them alone when none are sent', function () {
    [$user, $assistant] = setUpAgentAssistant();
    $update = fn (array $changes) => $this->actingAs($user)->patchJson(route('assistants.update', ['assistant' => $assistant->id]), $changes);

    $update(['tools' => ['ask_user', 'go_to']])->assertSuccessful();
    $update(['description' => 'Changed'])->assertSuccessful();

    $this->getJson(route('assistants.show', ['assistant' => $assistant->id]))->assertJsonPath('tools', ['ask_user', 'go_to']);
    $update(['tools' => ['launch_rocket']])->assertJsonValidationErrors('tools.0');
});

it('gives a new NPC the tools of worlds, or only the ones picked', function (array $tools, array $expected) {
    $this->actingAs(User::factory()->create())->post(route('npcs.store'), [
        'name' => 'Rex',
        'body' => 'humanoid',
        'vrm' => UploadedFile::fake()->create('rex.vrm', 1),
        ...$tools,
    ], ['Accept' => 'application/json'])->assertCreated();

    expect(Assistant::sole()->toolNames())->toEqualCanonicalizing($expected);
})->with([
    'nothing sent' => [[], ['adjust_sentiments', ...ToolCatalog::namesInGroup('world')]],
    'one picked' => [['tools' => '["give"]'], ['give']],
    'all unticked' => [['tools' => '[]'], []],
]);

it('gives a new assistant no tools until some are picked', function () {
    $this->actingAs(User::factory()->create())->post(route('assistants.store'), [
        'name' => 'Ada',
        'slug' => 'ada',
        'mode' => 'agent',
        'portrait_type' => 'avatar3d',
    ], ['Accept' => 'application/json'])->assertCreated();

    expect(Assistant::sole()->toolNames())->toBe([]);
});

it('offers the picked optional tools alongside the built-in report tools', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant();
    Tool::query()->delete();
    $assistant->tools()->create(['name' => 'basic_calculator']);
    $server = McpServer::factory()->for($user)->create(['name' => 'Office', 'url' => 'https://fake-mcp.test/mcp', 'capabilities' => ['tools' => []]]);
    $server->assistantMcpServers()->create(['assistant_id' => $assistant->id])->tools()->create(['name' => 'read_page']);
    fakeMcpServer($server->url, ['tools' => []], ['read_page', 'send_page']);
    fakeTurn(finalAnswerResponse('Hi.'));

    $this->actingAs($user)->postJson(route('conversations.sendMessage', ['assistant' => $assistant->id, 'conversation' => $conversation->id]), ['message' => ['content' => 'Hello']])->assertSuccessful();

    expect(llmToolNames())->toBe(['basic_calculator', 'office__read_page', 'deliver_report', 'export_report_pdf']);
});

it('keeps an unpicked action out of the steps of a plan', function () {
    $scenario = worldStateScenario(fakeReply: false);
    $scenario[4]->update(['behavior' => 'autonomous']);
    $scenario[1]->tools()->whereNotIn('name', ['plan', 'wander'])->delete();
    fakeTurn(finalAnswerResponse('Hi.'));

    sendWorldMessage($this, $scenario, ['user' => ['x' => 8, 'y' => 0, 'z' => -8], 'residents' => [$scenario[4]->id => ['x' => 5, 'y' => 0, 'z' => -3]]])->assertSuccessful();

    $tools = collect(Http::recorded()[0][0]['tools'])->keyBy('function.name');
    expect($tools->keys()->all())->toEqualCanonicalizing(['plan', 'wander'])
        ->and($tools['plan']['function']['parameters']['properties']['steps']['items']['properties']['action']['enum'])->toEqualCanonicalizing(['pose', 'do', 'stay', 'wander'])
        ->and(promptOfRequest())->toContain('yours are: wander, plan.');
});

it('saves the tools picked from an MCP server only for its own user', function () {
    [$user, $assistant, $server] = connectableAssistant(['tools' => []]);
    $connection = $server->assistantMcpServers()->create(['assistant_id' => $assistant->id]);
    $url = route('assistants.mcp-servers.tools.update', ['assistant' => $assistant->id, 'mcpServer' => $server->id]);

    $this->actingAs($user)->putJson($url, ['tools' => ['read_page']])->assertSuccessful();
    $this->actingAs(User::factory()->create())->putJson($url, ['tools' => []])->assertNotFound();

    expect($connection->tools()->pluck('name')->all())->toBe(['read_page'])
        ->and($assistant->toolNames())->toBe(ToolCatalog::names());
});
