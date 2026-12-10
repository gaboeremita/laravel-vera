<?php

use App\Enums\AssistantKind;
use App\Models\Assistants\Assistant;
use App\Models\Assistants\AssistantUser;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

uses(RefreshDatabase::class);

beforeEach(function () {
    Storage::fake('public');
});

it('lists the user\'s assistants with the conversations they had', function () {
    $assistantUser = AssistantUser::factory()->create();
    $user = $assistantUser->user;
    $assistantUser->conversations()->create(['title' => 'First'])->forceFill(['updated_at' => '2026-01-02 10:00:00'])->saveQuietly();
    $assistantUser->conversations()->create(['title' => 'Second'])->forceFill(['updated_at' => '2026-03-04 10:00:00'])->saveQuietly();
    AssistantUser::factory()->for($assistantUser->assistant)->create()->conversations()->create(['title' => 'Someone else\'s']);
    $unused = AssistantUser::factory()->for($user)->create()->assistant;
    AssistantUser::factory()->for($user)->for(Assistant::factory()->state(['kind' => AssistantKind::WorldNpc]))->create();

    $assistants = $this->actingAs($user)->getJson(route('assistants.index'))->assertSuccessful()->assertJsonCount(2)->collect()->keyBy('id');

    expect($assistants[$assistantUser->assistant_id])->conversations_count->toBe(2)->last_activity->toBe('2026-03-04 10:00:00')
        ->and($assistants[$unused->id])->conversations_count->toBe(0)->last_activity->toBeNull();
});

it('shows the default emotion on the card of an assistant without a card image', function () {
    $assistantUser = AssistantUser::factory()->create();
    $assistantUser->assistant->emotions()->create(['name' => 'happy'])->image()->create(['path' => 'happy.png', 'disk' => 'public', 'mime_type' => 'image/png', 'size' => 1]);
    $assistantUser->assistant->emotions()->create(['name' => 'default'])->image()->create(['path' => 'default.png', 'disk' => 'public', 'mime_type' => 'image/png', 'size' => 1]);
    $this->actingAs($assistantUser->user);

    expect($this->getJson(route('assistants.index'))->json('0.image_url'))->toEndWith('default.png');

    $assistantUser->assistant->cardImage()->create(['path' => 'card.png', 'disk' => 'public', 'mime_type' => 'image/png', 'size' => 1]);
    expect($this->getJson(route('assistants.index'))->json('0.image_url'))->toEndWith('card.png');
});

it('creates an assistant with their emotions and images', function () {
    $user = User::factory()->create();

    $this->actingAs($user)->post(route('assistants.store'), [
        'name' => 'Iris',
        'slug' => 'iris',
        'prompt' => json_encode(['role' => 'A gardener']),
        'emotions' => [['name' => 'default', 'image' => UploadedFile::fake()->image('default.png')]],
        'restricted_emotions' => [['name' => 'flirty', 'image' => UploadedFile::fake()->image('flirty.png')]],
    ])->assertCreated();

    $assistant = $user->assistants()->sole();
    expect($assistant)->prompt->toBe(['role' => 'A gardener'])->kind->toBe(AssistantKind::Assistant)
        ->and($assistant->emotions()->pluck('restricted', 'name')->all())->toBe(['default' => false, 'flirty' => true]);
    $assistant->emotions->each(fn ($emotion) => Storage::disk('public')->assertExists($emotion->image->path));
});

it('rejects an assistant whose emotions can\'t be used', function (array $emotions, array $restrictedEmotions, string $message) {
    $withImages = fn (array $names) => array_map(fn (string $name) => ['name' => $name, 'image' => UploadedFile::fake()->image("{$name}.png")], $names);

    $this->actingAs(User::factory()->create())->postJson(route('assistants.store'), [
        'name' => 'Iris',
        'slug' => 'iris',
        'emotions' => $withImages($emotions),
        'restricted_emotions' => $withImages($restrictedEmotions),
    ])->assertUnprocessable()->assertJsonValidationErrors(['emotions' => $message]);

    expect(Assistant::count())->toBe(0);
})->with([
    'no default' => [['happy'], [], 'A "default" emotion is required.'],
    'the same name twice' => [['default', 'happy'], ['happy'], 'Emotion names must be unique across emotions and restricted_emotions.'],
]);

it('returns 404 for an assistant the user doesn\'t have', function () {
    $assistant = AssistantUser::factory()->create()->assistant;
    $this->actingAs(User::factory()->create());

    $this->getJson(route('assistants.show', ['assistant' => $assistant->id]))->assertNotFound();
    $this->patchJson(route('assistants.update', ['assistant' => $assistant->id]), ['name' => 'Taken'])->assertNotFound();
    $this->deleteJson(route('assistants.destroy', ['assistant' => $assistant->id]))->assertNotFound();

    $this->assertModelExists($assistant);
});

it('shows the mode of an assistant', function (string $mode) {
    [$user, $assistant] = setUpAgentAssistant($mode);

    $this->actingAs($user)->getJson(route('assistants.show', ['assistant' => $assistant->id]))
        ->assertSuccessful()
        ->assertJsonPath('mode', $mode);
})->with(['agent', 'assistant']);
