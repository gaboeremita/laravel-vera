<?php

use App\Enums\AssistantKind;
use App\Enums\Posture;
use App\Models\Ai\AiModel;
use App\Models\Assistants\Assistant;
use App\Models\Assistants\AssistantUser;
use App\Models\Conversations\Conversation;
use App\Models\Assistants\Pose;
use App\Models\World\Regions\Region;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Testing\TestResponse;

uses(RefreshDatabase::class);

function sendToolWorldMessage($test, array $scenario): TestResponse
{
    return sendWorldMessage($test, $scenario, [
        'user' => ['x' => 5, 'y' => 0, 'z' => -3],
        'residents' => [$scenario[4]->id => ['x' => -5, 'y' => 0, 'z' => 2]],
    ]);
}

it('offers the world tools, with go_to limited to the world\'s real ids', function () {
    $scenario = worldStateScenario(fakeReply: false);
    fakeTurn(finalAnswerResponse('Hello.'));

    sendToolWorldMessage($this, $scenario)->assertSuccessful();

    /** @var Request $request */
    $request = Http::recorded()[0][0];
    $tools = collect($request['tools'])->keyBy('function.name');
    expect($tools->keys()->sort()->values()->all())->toBe(['ask_for', 'check_holds', 'describe', 'follow', 'give', 'go_to', 'plan', 'stop', 'swim_to_edge', 'use', 'wander', 'what_is_in', 'where_can_i', 'zone']);
    expect($tools['go_to']['function']['parameters']['properties']['target']['enum'])
        ->toContain('pool-terrace')
        ->toContain('studio')
        ->toContain('pool-lounger-1');
    expect($tools['what_is_in']['function']['parameters']['properties']['place']['enum'])->toContain('gallery');
});

it('returns a use action for a spot activity', function () {
    $scenario = worldStateScenario(fakeReply: false);
    fakeTurn(toolCallResponse('call_1', 'use', ['spot' => 'pool-lounger-1-seat', 'activity' => 'recline']), finalAnswerResponse('Time to relax.'));

    sendToolWorldMessage($this, $scenario)
        ->assertSuccessful()
        ->assertJsonPath('action', ['verb' => 'use', 'target' => 'pool-lounger-1-seat', 'activity' => 'recline', 'pose' => null]);
});

it('rejects an activity the spot does not offer', function () {
    $scenario = worldStateScenario(fakeReply: false);
    fakeTurn(toolCallResponse('call_1', 'use', ['spot' => 'pool-lounger-1-seat', 'activity' => 'swim']), finalAnswerResponse('Hm.'));

    sendToolWorldMessage($this, $scenario)->assertSuccessful()->assertJsonPath('action', null);
    expect(toolResultSentBack())->toContain('\"swim\" cannot be done at pool-lounger-1-seat')->toContain('recline');
});

it('returns a zone action for an activity of the place she is in', function () {
    $scenario = worldStateScenario(fakeReply: false);
    fakeTurn(toolCallResponse('call_1', 'zone', ['activity' => 'swim']), finalAnswerResponse('Into the water.'));

    sendWorldMessage($this, $scenario, [
        'user' => ['x' => 5, 'y' => 0, 'z' => -3],
        'residents' => [$scenario[4]->id => ['x' => 5, 'y' => 0, 'z' => -3]],
    ])->assertSuccessful()->assertJsonPath('action', ['verb' => 'zone', 'target' => null, 'activity' => 'swim', 'pose' => null]);
});

it('rejects a zone activity offered somewhere else', function () {
    $scenario = worldStateScenario(fakeReply: false);
    fakeTurn(toolCallResponse('call_1', 'zone', ['activity' => 'swim']), finalAnswerResponse('Not here.'));

    sendToolWorldMessage($this, $scenario)->assertSuccessful()->assertJsonPath('action', null);
    expect(toolResultSentBack())->toContain('\"swim\" is not something you can do where you are');
});

it('returns the action she chose with a tool', function () {
    $scenario = worldStateScenario(fakeReply: false);
    fakeTurn(toolCallResponse('call_1', 'go_to', ['target' => 'pool-terrace']), finalAnswerResponse('On my way.'));

    sendToolWorldMessage($this, $scenario)
        ->assertSuccessful()
        ->assertJsonPath('content', 'On my way.')
        ->assertJsonPath('action', ['verb' => 'go_to', 'target' => 'pool-terrace', 'activity' => null]);
    expect(toolResultSentBack())->toContain('started');
});

it('returns follow and stop actions', function (string $tool, string $verb) {
    $scenario = worldStateScenario(fakeReply: false);
    fakeTurn(toolCallResponse('call_1', $tool, []), finalAnswerResponse('Okay.'));

    sendToolWorldMessage($this, $scenario)->assertSuccessful()->assertJsonPath('action', ['verb' => $verb, 'target' => null, 'activity' => null]);
})->with([
    'follow' => ['follow', 'follow'],
    'stop' => ['stop', 'stop'],
]);

it('gives an unknown place back to her as an error within the same turn', function () {
    $scenario = worldStateScenario(fakeReply: false);
    fakeTurn(toolCallResponse('call_1', 'go_to', ['target' => 'moon']), finalAnswerResponse('I cannot find that.'));

    sendToolWorldMessage($this, $scenario)->assertSuccessful()->assertJsonPath('action', null);
    expect(toolResultSentBack())->toContain('There is no place, thing or spot called \"moon\"');
});

it('runs every action she takes in a turn, one after another', function () {
    $scenario = worldStateScenario(fakeReply: false);
    fakeTurn(
        toolCallResponse('call_1', 'go_to', ['target' => 'user']),
        toolCallResponse('call_2', 'use', ['spot' => 'pool-lounger-1-seat', 'activity' => 'recline']),
        finalAnswerResponse('Coming to sit with you.'),
    );

    sendToolWorldMessage($this, $scenario)->assertSuccessful()
        ->assertJsonPath('action.verb', 'plan')
        ->assertJsonPath('action.steps.0', ['verb' => 'go_to', 'target' => 'user', 'activity' => null, 'pose' => null, 'description' => null])
        ->assertJsonPath('action.steps.1', ['verb' => 'use', 'target' => 'pool-lounger-1-seat', 'activity' => 'recline', 'pose' => null, 'description' => null]);
});

it('walks her to the thing a spot belongs to when she goes to a spot', function () {
    $scenario = worldStateScenario(fakeReply: false);
    fakeTurn(toolCallResponse('call_1', 'go_to', ['target' => 'pool-lounger-1-seat']), finalAnswerResponse('Over there.'));

    sendToolWorldMessage($this, $scenario)->assertSuccessful()->assertJsonPath('action', ['verb' => 'go_to', 'target' => 'pool-lounger-1', 'activity' => null]);
});

it('lists where an activity is available nearest to her first, with the distance', function () {
    $scenario = worldStateScenario(fakeReply: false);
    $layout = $scenario[3]->layout;
    $layout['objects'][] = [
        'id' => 'studio-couch', 'name' => 'Couch', 'description' => 'A low couch by the keyboards.',
        'position' => ['x' => -6, 'y' => 0, 'z' => 3], 'zoneId' => 'studio',
        'spots' => [[
            'id' => 'studio-couch-seat',
            'position' => ['x' => -6, 'y' => 0, 'z' => 3], 'facing' => 0.0,
            'approach' => ['x' => -6, 'y' => 0, 'z' => 3.6],
            'activities' => [['id' => 'recline', 'name' => 'Recline', 'posture' => 'reclining', 'pose' => null]],
        ]],
    ];
    $scenario[3]->update(['layout' => $layout]);
    fakeTurn(toolCallResponse('call_1', 'where_can_i', ['activity' => 'recline']), finalAnswerResponse('Right here.'));

    sendToolWorldMessage($this, $scenario)->assertSuccessful();

    $matches = json_decode(toolResultSentBack(), true)['matches'];
    expect(collect($matches)->map(fn (array $match) => [$match['spotId'], $match['metersAway']])->all())
        ->toBe([['studio-couch-seat', 1], ['pool-lounger-1-seat', 12]]);
});

it('answers where an activity is available', function () {
    $scenario = worldStateScenario(fakeReply: false);
    fakeTurn(toolCallResponse('call_1', 'where_can_i', ['activity' => 'recline']), finalAnswerResponse('By the pool.'));

    sendToolWorldMessage($this, $scenario)->assertSuccessful();
    expect(toolResultSentBack())->toContain('Pool terrace')->toContain('pool-lounger-1-seat')->toContain('recline');
});

it('describes what a place contains', function () {
    $scenario = worldStateScenario(fakeReply: false);
    fakeTurn(toolCallResponse('call_1', 'what_is_in', ['place' => 'pool-terrace']), finalAnswerResponse('A lounger.'));

    sendToolWorldMessage($this, $scenario)->assertSuccessful();
    expect(toolResultSentBack())->toContain('An open terrace with an infinity pool.')->toContain('Pool lounger')->toContain('Swim');
});

it('describes a place or thing', function () {
    $scenario = worldStateScenario(fakeReply: false);
    fakeTurn(toolCallResponse('call_1', 'describe', ['id' => 'pool-lounger-1']), finalAnswerResponse('A lounger.'));

    sendToolWorldMessage($this, $scenario)->assertSuccessful();
    expect(toolResultSentBack())->toContain('A white lounger by the pool.')->toContain('Pool terrace');
});

it('refuses a world conversation with an assistant whose model cannot call tools', function () {
    $scenario = worldStateScenario();
    AiModel::query()->update(['supports_tools' => false]);

    sendToolWorldMessage($this, $scenario)
        ->assertUnprocessable()
        ->assertJsonPath('message', 'Assistants living in a world need a model that supports tool calling. Choose one in this assistant\'s settings.');
});

it('gives NPCs the world tools on the default model', function () {
    config([
        'ai.default.url' => 'https://fake-llm.test/chat/completions',
        'ai.default.model' => 'fake-default',
        'ai.default.format' => 'generic',
    ]);
    $user = User::factory()->create();
    $npc = Assistant::factory()->create(['kind' => AssistantKind::WorldNpc, 'mode' => 'assistant']);
    $assistantUser = AssistantUser::factory()->create(['user_id' => $user->id, 'assistant_id' => $npc->id]);
    $conversation = Conversation::factory()->forAssistantUser($assistantUser)->create();
    $world = Region::factory()->forUser($user)->withLayout()->create();
    $resident = $world->residents()->create(['assistant_id' => $npc->id, 'position' => ['x' => 0, 'y' => 0, 'z' => 0], 'behavior' => 'roam']);
    fakeTurn(toolCallResponse('call_1', 'go_to', ['target' => 'studio']), finalAnswerResponse('This way.'));

    $this->actingAs($user)->postJson(route('conversations.sendMessage', ['assistant' => $npc->id, 'id' => $conversation->id]), [
        'message' => ['content' => 'Show me the studio.'],
        'worldId' => $world->world_id, 'regionId' => $world->id,
    ])->assertSuccessful()->assertJsonPath('action.target', 'studio');

    expect($resident->exists)->toBeTrue();
});

it('returns a plan of several steps, checked before anything starts', function () {
    $scenario = worldStateScenario(fakeReply: false);
    fakeTurn(toolCallResponse('call_1', 'plan', [
        'goal' => 'relax by the pool',
        'steps' => [
            ['action' => 'go_to', 'target' => 'pool-terrace'],
            ['action' => 'zone', 'activity' => 'swim'],
            ['action' => 'use', 'spot' => 'pool-lounger-1-seat', 'activity' => 'recline'],
            ['action' => 'do', 'description' => 'hums a song with her eyes closed'],
        ],
    ]), finalAnswerResponse('(I need the sun) *heads out for a swim, then the lounger*'));

    sendToolWorldMessage($this, $scenario)
        ->assertSuccessful()
        ->assertJsonPath('action.verb', 'plan')
        ->assertJsonPath('action.target', 'relax by the pool')
        ->assertJsonPath('action.steps.0', ['verb' => 'go_to', 'target' => 'pool-terrace', 'activity' => null, 'pose' => null, 'description' => null])
        ->assertJsonPath('action.steps.1.activity', 'swim')
        ->assertJsonPath('action.steps.2', ['verb' => 'use', 'target' => 'pool-lounger-1-seat', 'activity' => 'recline', 'pose' => null, 'description' => null])
        ->assertJsonPath('action.steps.3.description', 'hums a song with her eyes closed');
});

it('gives a plan with a bad step back to her with the step number', function (array $step, string $error) {
    $scenario = worldStateScenario(fakeReply: false);
    fakeTurn(toolCallResponse('call_1', 'plan', [
        'goal' => 'do something',
        'steps' => [['action' => 'go_to', 'target' => 'studio'], $step],
    ]), finalAnswerResponse('Hm.'));

    sendToolWorldMessage($this, $scenario)->assertSuccessful()->assertJsonPath('action', null);
    expect(toolResultSentBack())->toContain('Step 2:')->toContain($error);
})->with([
    'unknown place' => [['action' => 'go_to', 'target' => 'moon'], 'no place, thing or spot called \\"moon\\"'],
    'use step without its spot' => [['action' => 'use', 'target' => 'pool-lounger-1-seat', 'activity' => 'recline'], 'a use step names it in spot'],
    'zone activity of another place' => [['action' => 'zone', 'activity' => 'swim'], 'not something you can do in the place you will be in'],
    'do with no description' => [['action' => 'do'], 'needs a description'],
    'unknown pose' => [['action' => 'pose', 'pose' => 'backflip'], 'no pose called \\"backflip\\"'],
]);

it('plays the pose she picks from her own library for an activity', function (array $arguments, ?string $pose) {
    $scenario = worldStateScenario(fakeReply: false);
    Pose::factory()->posture(Posture::Reclining)->create(['assistant_id' => $scenario[1]->id, 'name' => 'lounge_back']);
    fakeTurn(toolCallResponse('call_1', 'use', ['spot' => 'pool-lounger-1-seat', 'activity' => 'recline', ...$arguments]), finalAnswerResponse('Ah.'));

    sendToolWorldMessage($this, $scenario)->assertSuccessful()->assertJsonPath('action.pose', $pose);
})->with([
    'her chosen pose' => [['pose' => 'lounge_back'], 'lounge_back'],
    'no choice and the activity names no pose' => [[], null],
]);

it('rejects a pose she does not have', function () {
    $scenario = worldStateScenario(fakeReply: false);
    Pose::factory()->create(['assistant_id' => $scenario[1]->id, 'name' => 'prepare_drink']);
    fakeTurn(toolCallResponse('call_1', 'use', ['spot' => 'pool-lounger-1-seat', 'activity' => 'recline', 'pose' => 'backflip']), finalAnswerResponse('Hm.'));

    sendToolWorldMessage($this, $scenario)->assertSuccessful()->assertJsonPath('action', null);
    expect(toolResultSentBack())->toContain('You have no pose called \\"backflip\\"')->toContain('prepare_drink');
});

it('goes to the user', function () {
    $scenario = worldStateScenario(fakeReply: false);
    fakeTurn(toolCallResponse('call_1', 'go_to', ['target' => 'user']), finalAnswerResponse('Coming.'));

    sendToolWorldMessage($this, $scenario)->assertSuccessful()->assertJsonPath('action', ['verb' => 'go_to', 'target' => 'user', 'activity' => null]);
});

it('swims to the edge on her own', function () {
    $scenario = worldStateScenario(fakeReply: false);
    fakeTurn(toolCallResponse('call_1', 'swim_to_edge', []), finalAnswerResponse('(My arms are tired) *swims to the side and rests*'));

    sendToolWorldMessage($this, $scenario)->assertSuccessful()->assertJsonPath('action', ['verb' => 'swim_to_edge', 'target' => null, 'activity' => null]);
});

it('wanders around a place or around where she is', function (array $arguments, ?string $target) {
    $scenario = worldStateScenario(fakeReply: false);
    fakeTurn(toolCallResponse('call_1', 'wander', $arguments), finalAnswerResponse('(Let us see) *drifts off to explore*'));

    sendToolWorldMessage($this, $scenario)->assertSuccessful()->assertJsonPath('action', ['verb' => 'wander', 'target' => $target, 'activity' => null]);
})->with([
    'a place' => [['place' => 'gallery'], 'gallery'],
    'around her' => [[], null],
]);

it('still does the activity when her pose has no version for its posture, and tells her which poses fit', function () {
    $scenario = worldStateScenario(fakeReply: false);
    Pose::factory()->create(['assistant_id' => $scenario[1]->id, 'name' => 'flirty']);
    Pose::factory()->posture(Posture::Reclining)->create(['assistant_id' => $scenario[1]->id, 'name' => 'sunbathe']);
    fakeTurn(toolCallResponse('call_1', 'use', ['spot' => 'pool-lounger-1-seat', 'activity' => 'recline', 'pose' => 'flirty']), finalAnswerResponse('Ah.'));

    sendToolWorldMessage($this, $scenario)->assertSuccessful()
        ->assertJsonPath('action', ['verb' => 'use', 'target' => 'pool-lounger-1-seat', 'activity' => 'recline', 'pose' => null]);
    expect(toolResultSentBack())->toContain('has no reclining version')->toContain('Your reclining poses: sunbathe');
});

it('runs an NPC on the model chosen for it instead of the default', function () {
    config(['ai.default.url' => 'https://default-llm.test/chat/completions', 'ai.default.model' => 'default', 'ai.default.format' => 'generic']);
    [$user, , , $world] = worldStateScenario(fakeReply: false);
    $npc = Assistant::factory()->create(['kind' => AssistantKind::WorldNpc, 'mode' => 'assistant']);
    $assistantUser = AssistantUser::factory()->create(['user_id' => $user->id, 'assistant_id' => $npc->id]);
    $conversation = Conversation::factory()->forAssistantUser($assistantUser)->create();
    $world->residents()->create(['assistant_id' => $npc->id, 'position' => ['x' => 0, 'y' => 0, 'z' => 0], 'behavior' => 'stationary']);
    $this->actingAs($user)->putJson(route('settings.selectModel', ['assistant' => $npc->id]), ['ai_model_id' => AiModel::query()->value('id')])->assertSuccessful();
    Http::fake([
        'fake-llm.test/*' => Http::response(finalAnswerResponse('Hi.')),
        'default-llm.test/*' => Http::response(finalAnswerResponse('Wrong model.')),
    ]);

    $this->actingAs($user)->postJson(route('conversations.sendMessage', ['assistant' => $npc->id, 'id' => $conversation->id]), [
        'message' => ['content' => 'Hello.'],
        'worldId' => $world->world_id, 'regionId' => $world->id,
    ])->assertSuccessful()->assertJsonPath('content', 'Hi.');
});

it('tells her a spot someone else holds is taken, from the occupied spots sent with the message', function () {
    $scenario = worldStateScenario(fakeReply: false);
    fakeTurn(toolCallResponse('call_1', 'use', ['spot' => 'pool-lounger-1-seat', 'activity' => 'recline']), finalAnswerResponse('Someone is already there.'));

    sendWorldMessage($this, $scenario, [
        'user' => ['x' => 5, 'y' => 0, 'z' => -3],
        'residents' => [$scenario[4]->id => ['x' => -5, 'y' => 0, 'z' => 2]],
    ], ['occupiedSpots' => ['pool-lounger-1-seat']])
        ->assertSuccessful()
        ->assertJsonPath('action', null);

    expect(toolResultSentBack())->toContain('pool-lounger-1-seat is taken')->toMatch('/Free spots there: |Every spot there is taken/');
    expect(json_encode(Http::recorded()[0][0]->data()))->toContain('Available activities:\\nYou are: standing');
});
