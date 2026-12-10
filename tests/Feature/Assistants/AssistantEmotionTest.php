<?php

use App\Models\Assistants\AssistantUser;
use App\Models\Assistants\Emotion;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

uses(RefreshDatabase::class);

beforeEach(function () {
    Storage::fake('public');
    $this->assistantUser = AssistantUser::factory()->create();
    $this->assistant = $this->assistantUser->assistant;
    $this->actingAs($this->assistantUser->user);
});

it('adds an emotion with its image and face', function () {
    $this->post(route('assistants.emotions.store', ['assistant' => $this->assistant->id]), [
        'name' => 'happy',
        'restricted' => true,
        'image' => UploadedFile::fake()->image('happy.png'),
        'vrm_blendshapes' => [['expression' => 'joy', 'weight' => 80]],
    ])->assertCreated()->assertJsonPath('name', 'happy')->assertJsonPath('vrm_blendshapes.0.weight', 0.8);

    $emotion = $this->assistant->emotions()->sole();
    expect($emotion->restricted)->toBeTrue();
    Storage::disk('public')->assertExists($emotion->image->path);
});

it('replaces the image of an emotion and deletes the old file', function () {
    $emotion = $this->assistant->emotions()->create(['name' => 'happy']);
    $route = route('assistants.emotions.update', ['assistant' => $this->assistant->id, 'emotion' => $emotion->id]);

    $this->post($route, ['image' => UploadedFile::fake()->image('first.png')])->assertSuccessful();
    $firstPath = $emotion->image()->sole()->path;
    $this->post($route, ['name' => 'cheerful', 'image' => UploadedFile::fake()->image('second.png')])->assertSuccessful()->assertJsonPath('name', 'cheerful');

    Storage::disk('public')->assertMissing($firstPath)->assertExists($emotion->image()->sole()->path);
});

it('rejects a name another emotion of the assistant has', function () {
    $this->assistant->emotions()->create(['name' => 'happy']);
    $sad = $this->assistant->emotions()->create(['name' => 'sad']);

    $this->postJson(route('assistants.emotions.store', ['assistant' => $this->assistant->id]), ['name' => 'happy'])
        ->assertUnprocessable()->assertJsonValidationErrors(['name' => 'This emotion name already exists.']);
    $this->postJson(route('assistants.emotions.update', ['assistant' => $this->assistant->id, 'emotion' => $sad->id]), ['name' => 'happy'])
        ->assertUnprocessable()->assertJsonValidationErrors(['name' => 'This emotion name already exists.']);
    $this->postJson(route('assistants.emotions.update', ['assistant' => $this->assistant->id, 'emotion' => $sad->id]), ['name' => 'sad'])->assertSuccessful();
});

it('deletes an emotion and its image but keeps the default one', function () {
    $happy = $this->assistant->emotions()->create(['name' => 'happy']);
    $default = $this->assistant->emotions()->create(['name' => 'default']);
    $path = UploadedFile::fake()->image('happy.png')->store('emotions', 'public');
    $happy->image()->create(['path' => $path, 'disk' => 'public', 'mime_type' => 'image/png', 'size' => 1]);

    $this->deleteJson(route('assistants.emotions.destroy', ['assistant' => $this->assistant->id, 'emotion' => $happy->id]))->assertSuccessful();
    $this->deleteJson(route('assistants.emotions.destroy', ['assistant' => $this->assistant->id, 'emotion' => $default->id]))->assertUnprocessable();

    expect($this->assistant->emotions()->pluck('name')->all())->toBe(['default']);
    Storage::disk('public')->assertMissing($path);
});

it('returns 404 for an emotion of another assistant', function () {
    $emotion = Emotion::factory()->for(AssistantUser::factory()->create()->assistant)->create(['name' => 'theirs']);

    $this->postJson(route('assistants.emotions.update', ['assistant' => $this->assistant->id, 'emotion' => $emotion->id]), ['name' => 'taken'])->assertNotFound();
});
