<?php

use App\Actions\World\Inventory\ResolveInventory;
use App\DTOs\World\QuestSessionState;
use App\Models\Ai\AiModel;
use App\Models\Ai\AiProvider;
use App\Models\Ai\ImageGenModel;
use App\Models\Ai\ImageGenProvider;
use App\Models\Ai\VideoGenModel;
use App\Models\Ai\VideoGenProvider;
use App\Models\Archives\Archive;
use App\Models\Assistants\Assistant;
use App\Models\Assistants\AssistantUser;
use App\Models\Conversations\Conversation;
use App\Models\Mcp\McpServer;
use App\Models\Settings;
use App\Models\User;
use App\Models\World\Facts\Fact;
use App\Models\World\Inventory\Inventory;
use App\Models\World\Inventory\Item;
use App\Models\World\Quests\Quest;
use App\Models\World\Regions\Region;
use App\Models\World\Residents\WorldResident;
use App\Models\World\Sessions\WorldSession;
use App\Models\World\World;
use App\Models\World\WorldUser;
use Database\Factories\World\Quests\QuestFactory;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/*
|--------------------------------------------------------------------------
| Test Case
|--------------------------------------------------------------------------
|
| The closure you provide to your test functions is always bound to a specific PHPUnit test
| case class. By default, that class is "PHPUnit\Framework\TestCase". Of course, you may
| need to change it using the "pest()" function to bind different classes or traits.
|
*/

pest()->extend(TestCase::class)
 // ->use(RefreshDatabase::class)
    ->in('Feature');

/*
|--------------------------------------------------------------------------
| Expectations
|--------------------------------------------------------------------------
|
| When you're writing tests, you often need to check that values meet certain conditions. The
| "expect()" function gives you access to a set of "expectations" methods that you can use
| to assert different things. Of course, you may extend the Expectation API at any time.
|
*/

expect()->extend('toBeOne', function () {
    return $this->toBe(1);
});

/*
|--------------------------------------------------------------------------
| Functions
|--------------------------------------------------------------------------
|
| While Pest is very powerful out-of-the-box, you may have some testing code specific to your
| project that you don't want to repeat in every file. Here you can also expose helpers as
| global functions to help you to reduce the number of lines of code in your test files.
|
*/

function setUpAgentAssistant(string $mode = 'agent', array $assistantAttributes = []): array
{
    $user = User::factory()->create();

    $provider = AiProvider::create([
        'user_id' => $user->id,
        'name' => 'Fake Provider',
        'url' => 'https://fake-llm.test/chat/completions',
        'api_key' => 'test-key',
        'config_schema' => [],
        'format' => 'generic',
    ]);

    $aiModel = AiModel::create([
        'provider_id' => $provider->id,
        'name' => 'Fake Model',
        'endpoint' => 'fake-model',
        'config' => [],
        'supports_tools' => true,
    ]);

    $assistant = Assistant::factory()->create([
        'mode' => $mode,
        ...$assistantAttributes,
    ]);

    $assistantUser = AssistantUser::factory()->create([
        'user_id' => $user->id,
        'assistant_id' => $assistant->id,
    ]);

    Settings::create([
        'user_id' => $user->id,
        'assistant_id' => $assistant->id,
        'data' => ['ai_model_id' => $aiModel->id],
    ]);

    $conversation = Conversation::factory()->forAssistantUser($assistantUser)->create();

    return [$user, $assistant, $conversation];
}

function setUpAssistantWithArchive(): array
{
    $user = User::factory()->create();
    $archive = Archive::factory()->create(['user_id' => $user->id]);
    $assistant = Assistant::factory()->create(['archive_id' => $archive->id]);

    AssistantUser::factory()->create([
        'user_id' => $user->id,
        'assistant_id' => $assistant->id,
    ]);

    return [$user, $assistant, $archive];
}

function finalAnswerResponse(string $content): array
{
    return [
        'choices' => [[
            'message' => ['content' => $content],
            'finish_reason' => 'stop',
        ]],
    ];
}

function configureImageGenModel(User $user, Assistant $assistant, string $url, ?int $timeout = null): ImageGenModel
{
    $provider = ImageGenProvider::create([
        'user_id' => $user->id,
        'name' => 'Fake Image Provider',
        'url' => $url,
        'api_key' => 'fake-image-key',
        'config_schema' => [],
        'format' => 'openrouter',
    ]);

    $imageGenModel = ImageGenModel::create([
        'provider_id' => $provider->id,
        'name' => 'Fake Image Model',
        'endpoint' => 'fake-image-model',
        'config' => $timeout ? ['timeout' => $timeout] : [],
    ]);

    $settings = Settings::where('user_id', $user->id)->where('assistant_id', $assistant->id)->first();
    $settings->update(['data' => [...$settings->data, 'image_gen_model_id' => $imageGenModel->id]]);

    return $imageGenModel;
}

function imageGenHttpResponse(string $imageData = 'fake-image-bytes'): array
{
    return [
        'data' => [[
            'b64_json' => base64_encode($imageData),
            'media_type' => 'image/png',
        ]],
    ];
}

function configureVideoGenModel(User $user, Assistant $assistant, array $config = []): VideoGenModel
{
    $videoGenModel = VideoGenModel::factory()
        ->for(VideoGenProvider::factory()->for($user), 'provider')
        ->create($config === [] ? [] : ['config' => $config]);

    $settings = Settings::where('user_id', $user->id)->where('assistant_id', $assistant->id)->first();
    $settings->update(['data' => [...$settings->data, 'video_gen_model_id' => $videoGenModel->id]]);

    return $videoGenModel;
}

/**
 * The description writer's JSON reply for a video request.
 */
function videoDescriptionResponse(string $description, ?int $duration = null, ?string $aspectRatio = null, ?bool $generateAudio = null): array
{
    return finalAnswerResponse(json_encode([
        'description' => $description,
        'duration' => $duration,
        'aspect_ratio' => $aspectRatio,
        'generate_audio' => $generateAudio,
    ]));
}

/**
 * @param  array<int, array<string, mixed>>  $nodes  glTF nodes; the scene's root nodes are those no other node lists as a child.
 */
function buildTestGlb(array $nodes): string
{
    $childIndexes = collect($nodes)->pluck('children')->filter()->flatten()->all();
    $rootIndexes = array_values(array_diff(array_keys($nodes), $childIndexes));

    $json = json_encode([
        'asset' => ['version' => '2.0'],
        'scene' => 0,
        'scenes' => [['nodes' => $rootIndexes]],
        'nodes' => array_values($nodes),
    ], JSON_UNESCAPED_SLASHES);
    $json = str_pad($json, (int) ceil(strlen($json) / 4) * 4, ' ');

    return pack('a4VV', 'glTF', 2, 12 + 8 + strlen($json)).pack('VV', strlen($json), 0x4E4F534A).$json;
}

function toolCallResponse(string $callId, string $toolName, array $arguments): array
{
    return [
        'choices' => [[
            'message' => [
                'content' => null,
                'tool_calls' => [[
                    'id' => $callId,
                    'type' => 'function',
                    'function' => ['name' => $toolName, 'arguments' => json_encode($arguments)],
                ]],
            ],
            'finish_reason' => 'tool_calls',
        ]],
    ];
}

/**
 * @return array{0: User, 1: Assistant, 2: Conversation, 3: Region, 4: WorldResident, 5: WorldSession}
 */
function worldStateScenario(array $worldAttributes = [], bool $fakeReply = true): array
{
    [$user, $assistant, $conversation] = setUpAgentAssistant('assistant');
    $world = Region::factory()->forUser($user)->withLayout()->create($worldAttributes);
    $resident = $world->residents()->create([
        'assistant_id' => $assistant->id,
        'position' => ['x' => 0, 'y' => 0, 'z' => 0],
        'behavior' => 'stationary',
    ]);
    $worldUser = WorldUser::where('world_id', $world->world_id)->where('user_id', $user->id)->firstOrFail();
    $session = WorldSession::factory()->create(['world_user_id' => $worldUser->id, 'region_id' => $world->id]);

    if ($fakeReply) {
        Http::fake(['fake-llm.test/*' => Http::response(finalAnswerResponse('Right here.'))]);
    }

    return [$user, $assistant, $conversation, $world, $resident, $session];
}

/**
 * Sends a message to the scenario's resident, continuing its conversation in the session.
 */
function sendWorldMessage($test, array $scenario, array $positions, array $extra = []): TestResponse
{
    [$user, , $conversation, $world, $resident, $session] = $scenario;
    $conversation->update(['world_session_id' => $session->id]);

    return $test->actingAs($user)->postJson(route('worlds.sessions.residents.chat.messages.store', [$world->world_id, $session->id, $resident->id]), [
        'message' => ['content' => 'Where are you, and where am I?'],
        'regionId' => $world->id,
        'positions' => $positions,
        ...$extra,
    ]);
}

/**
 * What a request told the model around the user's own words: the system
 * message, then the current user message, which carries this turn's sections.
 */
function offeredToolNames(): array
{
    return collect(Http::recorded()->first()[0]['tools'] ?? [])->pluck('function.name')->all();
}

function promptOfRequest(int $index = 0): string
{
    $messages = collect(Http::recorded()[$index][0]['messages'] ?? []);

    return collect([$messages->firstWhere('role', 'system')['content'] ?? '', $messages->last(fn (array $message) => $message['role'] === 'user')['content'] ?? ''])
        ->map(fn (mixed $content) => is_array($content) ? collect($content)->pluck('text')->implode("\n\n") : (string) $content)
        ->implode("\n\n");
}

function sentPrompt(): string
{
    Http::assertSent(fn () => true);

    return promptOfRequest(Http::recorded()->count() - 1);
}

/**
 * Fakes one agent turn: each response answers the next request to the fake LLM.
 */
function fakeTurn(array ...$responses): void
{
    $sequence = Http::sequence();
    foreach ($responses as $response) {
        $sequence->push($response);
    }
    Http::fake(['fake-llm.test/*' => $sequence]);
}

/**
 * The content of the tool result she was given back, from the request that followed her tool call.
 */
function toolResultSentBack(int $requestIndex = 1): string
{
    $request = Http::recorded()[$requestIndex][0];

    return collect($request['messages'])->where('role', 'tool')->last()['content'] ?? '';
}

/**
 * A world scenario whose session has the player's and the resident's inventories.
 *
 * @return array{0: User, 1: Assistant, 2: Conversation, 3: Region, 4: WorldResident, 5: WorldSession, 6: Inventory, 7: Inventory}
 */
function inventoryScenario(int $playerCredits = 100): array
{
    $scenario = worldStateScenario(fakeReply: false);
    [, , , $region, $resident, $session] = $scenario;

    $player = Inventory::factory()->forPlayer()->create(['world_session_id' => $session->id, 'credits' => $playerCredits]);
    $residentInventory = Inventory::factory()->forResident($resident)->create(['world_session_id' => $session->id]);

    return [...$scenario, $player, $residentInventory];
}

function worldItem(Region $region, array $attributes = []): Item
{
    return Item::factory()->create(['world_id' => $region->world_id, ...$attributes]);
}

function worldFact(WorldResident $holder, array $attributes = []): Fact
{
    return Fact::factory()->create(['world_resident_id' => $holder->id, ...$attributes]);
}

/**
 * A quest of the world whose definition is the factory's default with the given keys replaced.
 *
 * @param  array<string, mixed>  $definition
 * @param  array<string, mixed>  $attributes
 */
function worldQuest(World $world, array $definition = [], array $attributes = []): Quest
{
    return Quest::factory()->create(['world_id' => $world->id, 'definition' => [...QuestFactory::defaultDefinition(), ...$definition], ...$attributes]);
}

/**
 * Gives the world sentiments named as given, each with a short scale.
 *
 * @param  array<int, string>  $names
 */
function worldSentiments(World $world, array $names = ['romance', 'trust', 'liking']): World
{
    $world->update(['sentiment_definitions' => World::factory()->withSentiments($names)->raw()['sentiment_definitions']]);

    return $world;
}

function questStateOf(WorldSession $session): QuestSessionState
{
    return QuestSessionState::for($session, app(ResolveInventory::class)->forPlayer($session));
}

/**
 * A user's assistant and an MCP server of theirs with the capabilities given,
 * by default those of a server that manages its assistants at /admin. Null is
 * a server that wasn't asked for them yet.
 *
 * @return array{0: User, 1: Assistant, 2: McpServer}
 */
function connectableAssistant(?array $capabilities = ['extensions' => ['vera/assistant-administration' => ['path' => '/admin']]]): array
{
    $user = User::factory()->create();
    $assistant = Assistant::factory()->create(['name' => 'Clara']);
    $user->assistants()->attach($assistant);

    return [$user, $assistant, McpServer::factory()->for($user)->create(['url' => 'https://fake-mcp.test/mcp', 'token' => 'client-token', 'capabilities' => $capabilities])];
}

/**
 * What a server declares when it also offers skills.
 *
 * @param  array<string, mixed>  $capabilities  what else it offers
 * @return array<string, mixed>
 */
function offeringSkills(array $capabilities = []): array
{
    return [...$capabilities, 'extensions' => ['io.modelcontextprotocol/skills' => ['directoryRead' => true]]];
}

/**
 * Answers VERA's MCP handshake at the URL as a server that declares the
 * capabilities given and lists tools with the names given.
 *
 * @param  list<string>  $toolNames
 * @param  list<string>  $readOnlyToolNames  the ones it says change nothing
 * @param  array<string, array<string, string>>  $skills  the texts of each skill's files, by path
 * @param  array<string, array<string, string>>  $skillMetadata  what the header of a skill adds, by skill
 * @param  array<string, string>  $sharedFiles  the texts its skills share, by file name
 */
function fakeMcpServer(string $url, array $capabilities, array $toolNames = [], array $readOnlyToolNames = [], array $skills = [], array $skillMetadata = [], array $sharedFiles = []): void
{
    Http::fake([$url => function (Request $request) use ($capabilities, $toolNames, $readOnlyToolNames, $skills, $skillMetadata, $sharedFiles) {
        $message = json_decode($request->body(), true);

        return match ($message['method'] ?? null) {
            'server/discover' => Http::response(['jsonrpc' => '2.0', 'id' => $message['id'], 'error' => ['code' => -32601, 'message' => 'Method not found']]),
            'initialize' => Http::response(['jsonrpc' => '2.0', 'id' => $message['id'], 'result' => [
                'protocolVersion' => '2025-11-25',
                'capabilities' => (object) $capabilities,
                'serverInfo' => ['name' => 'fake', 'version' => '1.0.0'],
            ]]),
            'tools/list' => Http::response(['jsonrpc' => '2.0', 'id' => $message['id'], 'result' => [
                'tools' => array_map(fn (string $name): array => ['name' => $name, 'inputSchema' => ['type' => 'object', 'properties' => (object) []], 'annotations' => ['readOnlyHint' => in_array($name, $readOnlyToolNames, true)]], $toolNames),
            ]]),
            'skills/list' => Http::response(['jsonrpc' => '2.0', 'id' => $message['id'], 'result' => [
                'skills' => collect($skills)->map(fn (array $files, string $name): array => [
                    'uri' => "skill://{$name}/SKILL.md",
                    'frontmatter' => ['name' => $name, 'description' => "How to {$name}.", 'metadata' => (object) ($skillMetadata[$name] ?? [])],
                    'resources' => collect($files)->map(fn (string $text, string $path): array => ['uri' => "skill://{$name}/{$path}", 'digest' => 'sha256:'.hash('sha256', $text), 'size' => strlen($text)])->values()->all(),
                ])->values()->all(),
            ]]),
            'resources/list' => Http::response(['jsonrpc' => '2.0', 'id' => $message['id'], 'result' => [
                'resources' => collect($sharedFiles)->map(fn (string $text, string $name): array => ['uri' => "shared://{$name}", 'name' => $name, '_meta' => ['vera/digest' => 'sha256:'.hash('sha256', $text)]])->values()->all(),
            ]]),
            'resources/read' => Http::response(['jsonrpc' => '2.0', 'id' => $message['id'], 'result' => [
                'contents' => [['uri' => $message['params']['uri'], 'text' => $sharedFiles[Str::after($message['params']['uri'], 'shared://')] ?? $skills[Str::betweenFirst($message['params']['uri'], '://', '/')][Str::after(Str::after($message['params']['uri'], '://'), '/')]]],
            ]]),
            default => Http::response('', 202),
        };
    }]);
}
