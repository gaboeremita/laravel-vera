<?php

use App\Models\Ai\VoiceModel;
use App\Models\Ai\VoiceProvider;
use App\Models\Assistants\AssistantUser;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;

uses(RefreshDatabase::class);

it('lets two users each have a provider with the same name', function () {
    VoiceProvider::factory()->create(['name' => 'Orpheus']);
    $user = User::factory()->create();

    $this->actingAs($user)->postJson(route('voice-providers.store'), [
        'name' => 'Orpheus',
        'url' => 'http://127.0.0.1:5005/v1/audio/speech',
        'format' => 'openai_compatible',
    ])->assertCreated();
});

it('starts a model without voices and saves the ones it is given', function () {
    $user = User::factory()->create();
    $provider = VoiceProvider::factory()->for($user)->create();

    $modelId = $this->actingAs($user)->postJson(route('voice-models.store', ['provider' => $provider->id]), [
        'name' => 'Orpheus 3B',
        'endpoint' => 'orpheus',
    ])->assertCreated()->assertJsonPath('voices', [])->assertJsonPath('config', [])->json('id');

    $this->patchJson(route('voice-models.update', ['provider' => $provider->id, 'model' => $modelId]), [
        'voices' => ['tara', 'leo'],
    ])->assertSuccessful();

    expect(VoiceModel::findOrFail($modelId)->voices)->toBe(['tara', 'leo']);
});

it('clears a model\'s config', function () {
    $user = User::factory()->create();
    $provider = VoiceProvider::factory()->for($user)->create();
    $model = VoiceModel::factory()->create(['provider_id' => $provider->id, 'config' => ['timeout' => 30]]);

    $this->actingAs($user)->patchJson(route('voice-models.update', ['provider' => $provider->id, 'model' => $model->id]), ['config' => null])->assertSuccessful();

    expect($model->refresh()->config)->toBeNull();
});

it('saves the prompt of a provider and of a model', function () {
    $user = User::factory()->create();
    $model = VoiceModel::factory()->for(VoiceProvider::factory()->for($user), 'provider')->create();
    $this->actingAs($user);

    $this->patchJson(route('voice-providers.update', ['provider' => $model->provider_id]), [
        'prompt' => ['instructions' => ['Use <laugh> sparingly.']],
    ])->assertSuccessful();
    $this->patchJson(route('voice-models.update', ['provider' => $model->provider_id, 'model' => $model->id]), [
        'prompt' => ['tts instructions' => 'Speak slowly.'],
    ])->assertSuccessful();

    expect($model->provider->fresh())
        ->prompt->toBe(['instructions' => ['Use <laugh> sparingly.']])
        ->url->toBe($model->provider->url);
    expect($model->fresh())
        ->prompt->toBe(['tts instructions' => 'Speak slowly.'])
        ->voices->toBe(['tara']);
});

it('rejects a provider prompt without named sections', function () {
    $provider = VoiceProvider::factory()->create();

    $this->actingAs($provider->user)->patchJson(route('voice-providers.update', ['provider' => $provider->id]), [
        'prompt' => ['one line', 'another line'],
    ])->assertUnprocessable()->assertJsonValidationErrors(['prompt' => 'must be an object with named keys']);
});

it('rejects a model prompt without named sections', function () {
    $model = VoiceModel::factory()->create();

    $this->actingAs($model->provider->user)->patchJson(route('voice-models.update', ['provider' => $model->provider_id, 'model' => $model->id]), [
        'prompt' => ['one line', 'another line'],
    ])->assertUnprocessable()->assertJsonValidationErrors(['prompt' => 'must be an object with named keys']);
});

it('clears the prompt of a model when its last section is removed', function () {
    $model = VoiceModel::factory()->create(['prompt' => ['tts instructions' => 'Speak slowly.']]);

    $this->actingAs($model->provider->user)->patchJson(route('voice-models.update', ['provider' => $model->provider_id, 'model' => $model->id]), [
        'prompt' => [],
    ])->assertSuccessful();

    expect($model->fresh()->prompt)->toBe([]);
});

it('speaks with the latest voice model and voice chosen on the page', function () {
    $assistantUser = AssistantUser::factory()->create();
    $provider = VoiceProvider::factory()->for($assistantUser->user)->create();
    $firstModel = VoiceModel::factory()->for($provider, 'provider')->create(['endpoint' => 'first-model']);
    $secondModel = VoiceModel::factory()->for($provider, 'provider')->create(['endpoint' => 'second-model']);
    $assistant = ['assistant' => $assistantUser->assistant_id];
    Http::preventStrayRequests();
    Http::fake(['fake-tts.test/*' => Http::response('audio-bytes')]);
    $this->actingAs($assistantUser->user);

    $this->putJson(route('settings.update', $assistant), ['tts_model_id' => $firstModel->id])->assertSuccessful();
    $this->putJson(route('settings.update', $assistant), ['tts_voice' => 'leo'])->assertSuccessful();
    $this->postJson(route('voice.synthesize', $assistant), ['text' => 'Hello'])->assertSuccessful()->assertContent('audio-bytes');

    $this->putJson(route('settings.update', $assistant), ['tts_model_id' => $secondModel->id])->assertSuccessful();
    $this->putJson(route('settings.update', $assistant), ['tts_voice' => 'mia'])->assertSuccessful();
    $this->postJson(route('voice.synthesize', $assistant), ['text' => 'Hello again'])->assertSuccessful();

    expect(Http::recorded()->map(fn (array $exchange) => $exchange[0]->data())->all())->toBe([
        ['model' => 'first-model', 'input' => 'Hello', 'voice' => 'leo'],
        ['model' => 'second-model', 'input' => 'Hello again', 'voice' => 'mia'],
    ]);
});

it('speaks with the configured model and its own voice when the selected voice model is deleted', function () {
    config()->set('ai.tts', ['url' => 'https://fallback-tts.test/speech', 'key' => '', 'model' => 'fallback-model', 'format' => 'openai_compatible', 'voice' => 'tara', 'timeout' => 30]);
    $assistantUser = AssistantUser::factory()->create();
    $model = VoiceModel::factory()->for(VoiceProvider::factory()->for($assistantUser->user), 'provider')->create();
    $assistantUser->saveSettings(['tts_model_id' => $model->id, 'tts_voice' => 'leo']);
    $model->delete();
    Http::preventStrayRequests();
    Http::fake(['fallback-tts.test/*' => Http::response('audio-bytes')]);

    $this->actingAs($assistantUser->user)->postJson(route('voice.synthesize', ['assistant' => $assistantUser->assistant_id]), ['text' => 'Hello'])
        ->assertSuccessful()
        ->assertContent('audio-bytes');

    Http::assertSent(fn (Request $request) => $request['model'] === 'fallback-model' && $request['voice'] === 'tara');
});
