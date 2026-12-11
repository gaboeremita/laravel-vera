<?php

use App\Enums\AssistantBody;
use App\Enums\AssistantKind;
use App\Enums\Posture;
use App\Models\Assistants\Assistant;
use App\Models\Assistants\AssistantUser;
use App\Models\Assistants\Pose;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;

uses(RefreshDatabase::class);

/**
 * A binary glTF upload whose only content is animation clips with these names.
 *
 * @param  array<int, string>  $clipNames
 */
function clipModel(array $clipNames, string $filename = 'dog.glb'): UploadedFile
{
    $json = json_encode([
        'asset' => ['version' => '2.0'],
        'animations' => array_map(fn (string $name) => ['name' => $name, 'channels' => [], 'samplers' => []], $clipNames),
    ], JSON_UNESCAPED_SLASHES);
    $json = str_pad($json, (int) ceil(strlen($json) / 4) * 4, ' ');
    $glb = pack('a4VV', 'glTF', 2, 12 + 8 + strlen($json)).pack('VV', strlen($json), 0x4E4F534A).$json;

    return UploadedFile::fake()->createWithContent($filename, $glb);
}

/**
 * @return array{0: User, 1: Assistant}
 */
function ownedPet(array $clipNames = ['idle-01', 'walk', 'wag-tail']): array
{
    $user = User::factory()->create();
    $pet = Assistant::factory()->quadruped()->create();
    AssistantUser::factory()->create(['user_id' => $user->id, 'assistant_id' => $pet->id]);
    foreach ($clipNames as $name) {
        $pet->poses()->create(['name' => $name, 'posture' => Posture::Standing->value]);
    }

    return [$user, $pet];
}

function petInWorld(): array
{
    $scenario = worldStateScenario(fakeReply: false);
    $scenario[1]->update(['kind' => AssistantKind::WorldNpc, 'body' => AssistantBody::Quadruped]);
    $scenario[1]->poses()->create(['name' => 'wag-tail', 'posture' => Posture::Standing->value]);
    $scenario[4]->update(['behavior' => 'roam']);

    return $scenario;
}

it('creates a four-legged NPC from a GLB with one standing pose per clip', function () {
    Storage::fake('public');
    $user = User::factory()->create();

    $this->actingAs($user)->post(route('npcs.store'), [
        'name' => 'watchdogd_001',
        'body' => 'quadruped',
        'vrm' => clipModel(['idle-01', 'walk', 'eat']),
    ])->assertCreated();

    $pet = Assistant::where('name', 'watchdogd_001')->sole();
    expect($pet->body)->toBe(AssistantBody::Quadruped)
        ->and($pet->vrm)->not->toBeNull()
        ->and($pet->poses->map(fn (Pose $pose) => [$pose->name, $pose->posture])->all())
        ->toBe([['idle-01', Posture::Standing], ['walk', Posture::Standing], ['eat', Posture::Standing]]);
});

it('refuses a VRM, a file that is no GLB, and poses sent with a four-legged NPC', function (array $fields, string $error) {
    Storage::fake('public');
    $user = User::factory()->create();

    $this->actingAs($user)->postJson(route('npcs.store'), ['name' => 'watchdogd_001', 'body' => 'quadruped', ...$fields])
        ->assertUnprocessable()
        ->assertJsonValidationErrors($error);

    expect(Assistant::count())->toBe(0);
})->with([
    'a VRM' => fn () => [['vrm' => UploadedFile::fake()->create('dog.vrm', 10)], 'vrm'],
    'no GLB inside' => fn () => [['vrm' => UploadedFile::fake()->createWithContent('dog.glb', 'not a model')], 'vrm'],
    'poses' => fn () => [['vrm' => clipModel(['walk']), 'poses' => [['name' => 'wave']]], 'poses'],
]);

it('keeps a pose for each clip of a new model and drops the rest', function () {
    Storage::fake('public');
    [$user, $pet] = ownedPet(['idle-01', 'walk', 'wag-tail']);
    $walk = $pet->poses()->where('name', 'walk')->sole();

    $this->actingAs($user)->postJson(route('assistants.vrm.store', ['assistant' => $pet->id]), [
        'vrm' => clipModel(['walk', 'eat']),
    ])->assertCreated();

    expect($pet->poses()->pluck('name')->all())->toBe(['walk', 'eat'])
        ->and($pet->poses()->where('name', 'walk')->sole()->id)->toBe($walk->id);
});

it('takes a low-detail GLB for a four-legged body and refuses a VRM', function () {
    Storage::fake('public');
    [$user, $pet] = ownedPet();
    $this->actingAs($user)->postJson(route('assistants.vrm.store', ['assistant' => $pet->id]), ['vrm' => clipModel(['walk'])])->assertCreated();

    $this->actingAs($user)->postJson(route('assistants.vrm.lod.store', ['assistant' => $pet->id]), ['vrm' => UploadedFile::fake()->create('dog-far.vrm', 10)])
        ->assertUnprocessable();
    $this->actingAs($user)->postJson(route('assistants.vrm.lod.store', ['assistant' => $pet->id]), ['vrm' => clipModel(['walk'], 'dog-far.glb')])
        ->assertSuccessful();
});

it('refuses to add, rename or delete the poses of a body whose clips come from its model', function () {
    [$user, $pet] = ownedPet();
    $walk = $pet->poses()->where('name', 'walk')->sole();

    $this->actingAs($user)->postJson(route('assistants.poses.store', ['assistant' => $pet->id]), ['name' => 'sit'])->assertUnprocessable();
    $this->actingAs($user)->postJson(route('assistants.poses.update', ['assistant' => $pet->id, 'pose' => $walk->id]), ['name' => 'trot'])->assertUnprocessable();
    $this->actingAs($user)->deleteJson(route('assistants.poses.destroy', ['assistant' => $pet->id, 'pose' => $walk->id]))->assertUnprocessable();

    expect($pet->poses()->pluck('name')->all())->toBe(['idle-01', 'walk', 'wag-tail']);
});

it('offers a four-legged body only the poses it can choose, leaving idles and walking to the world', function () {
    [, $pet] = ownedPet(['idle-01', 'idle-02', 'walk', 'run', 'wag-tail', 'eat']);

    expect($pet->promptPoseNames()['regular'])->toBe(['wag-tail', 'eat']);
});

it('gives an animal no tools for objects, items or quests, and plan no object steps', function () {
    $scenario = petInWorld();
    fakeTurn(finalAnswerResponse('*wags tail*'));

    sendWorldMessage($this, $scenario, ['user' => ['x' => 5, 'y' => 0, 'z' => -3], 'residents' => [$scenario[4]->id => ['x' => -5, 'y' => 0, 'z' => 2]]])
        ->assertSuccessful();

    /** @var Request $request */
    $request = Http::recorded()[0][0];
    $tools = collect($request['tools'])->keyBy('function.name');
    expect($tools->keys()->sort()->values()->all())->toBe(['describe', 'follow', 'go_to', 'plan', 'stop', 'wander', 'what_is_in', 'where_can_i'])
        ->and($tools['plan']['function']['parameters']['properties']['steps']['items']['properties']['action']['enum'])
        ->not->toContain('use')->not->toContain('zone')->not->toContain('swim_to_edge');
});

it('tells an animal to answer only with sounds and actions', function () {
    $scenario = petInWorld();
    fakeTurn(finalAnswerResponse('*wags tail*'));

    sendWorldMessage($this, $scenario, ['user' => ['x' => 5, 'y' => 0, 'z' => -3], 'residents' => [$scenario[4]->id => ['x' => -5, 'y' => 0, 'z' => 2]]])
        ->assertSuccessful();

    expect(sentPrompt())->toContain('Every reply is made only of those sounds and actions.')
        ->toContain('You are an animal');
});

it('refuses to voice an animal', function () {
    [$user, $pet] = ownedPet();

    $this->actingAs($user)->postJson(route('voice.synthesize', ['assistant' => $pet->id]), ['text' => 'Woof!'])
        ->assertUnprocessable();
});
