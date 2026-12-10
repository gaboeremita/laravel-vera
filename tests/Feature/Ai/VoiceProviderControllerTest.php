<?php

use App\Models\Ai\VoiceModel;
use App\Models\Ai\VoiceProvider;
use App\Models\Assistants\AssistantUser;
use App\Models\User;
use App\Services\TtsProviders\TtsManager;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;

uses(RefreshDatabase::class);

it('creates, lists, updates and deletes a provider without ever returning its key', function () {
    $user = User::factory()->create();

    $created = $this->actingAs($user)->postJson(route('voice-providers.store'), [
        'name' => 'OpenAI TTS',
        'url' => 'https://api.openai.com/v1/audio/speech',
        'api_key' => 'secret-key',
        'format' => 'openai_tts',
    ])->assertCreated()->assertJsonMissingPath('api_key')->assertJsonPath('has_key', true);

    $providerId = $created->json('id');
    expect(VoiceProvider::findOrFail($providerId))
        ->api_key->toBe('secret-key')
        ->user_id->toBe($user->id);

    $this->actingAs($user)->getJson(route('voice-providers.index'))
        ->assertSuccessful()
        ->assertJsonCount(1)
        ->assertJsonPath('0.name', 'OpenAI TTS')
        ->assertJsonMissingPath('0.api_key');

    $this->actingAs($user)->patchJson(route('voice-providers.update', ['provider' => $providerId]), [
        'name' => 'OpenAI Speech',
    ])->assertSuccessful()->assertJsonPath('name', 'OpenAI Speech');

    $this->actingAs($user)->deleteJson(route('voice-providers.destroy', ['provider' => $providerId]))->assertSuccessful();

    expect(VoiceProvider::count())->toBe(0);
});

it('lets two users each have a provider with the same name', function () {
    VoiceProvider::factory()->create(['name' => 'Orpheus']);
    $user = User::factory()->create();

    $this->actingAs($user)->postJson(route('voice-providers.store'), [
        'name' => 'Orpheus',
        'url' => 'http://127.0.0.1:5005/v1/audio/speech',
        'format' => 'openai_compatible',
    ])->assertCreated();
});

it('creates, updates and deletes a model under a provider', function () {
    $user = User::factory()->create();
    $provider = VoiceProvider::factory()->for($user)->create();

    $created = $this->actingAs($user)->postJson(route('voice-models.store', ['provider' => $provider->id]), [
        'name' => 'Orpheus 3B',
        'endpoint' => 'orpheus',
    ])->assertCreated()->assertJsonPath('voices', [])->assertJsonPath('config', []);

    $modelId = $created->json('id');
    expect(VoiceModel::findOrFail($modelId)->provider_id)->toBe($provider->id);

    $this->actingAs($user)->patchJson(route('voice-models.update', ['provider' => $provider->id, 'model' => $modelId]), [
        'voices' => ['tara', 'leo'],
    ])->assertSuccessful();

    expect(VoiceModel::findOrFail($modelId)->voices)->toBe(['tara', 'leo']);

    $this->actingAs($user)->deleteJson(route('voice-models.destroy', ['provider' => $provider->id, 'model' => $modelId]))->assertSuccessful();

    expect(VoiceModel::count())->toBe(0);
});

it('clears a model\'s config', function () {
    $user = User::factory()->create();
    $provider = VoiceProvider::factory()->for($user)->create();
    $model = VoiceModel::factory()->create(['provider_id' => $provider->id, 'config' => ['timeout' => 30]]);

    $this->actingAs($user)->patchJson(route('voice-models.update', ['provider' => $provider->id, 'model' => $model->id]), ['config' => null])->assertSuccessful();

    expect($model->refresh()->config)->toBeNull();
});

it('hides another user\'s providers and models', function () {
    $owner = User::factory()->create();
    $intruder = User::factory()->create();
    $model = VoiceModel::factory()->for(VoiceProvider::factory()->for($owner), 'provider')->create();

    $this->actingAs($intruder)->getJson(route('voice-providers.index'))->assertSuccessful()->assertJsonCount(0);
    $this->actingAs($intruder)->patchJson(route('voice-providers.update', ['provider' => $model->provider_id]), ['name' => 'Taken'])->assertNotFound();
    $this->actingAs($intruder)->postJson(route('voice-models.store', ['provider' => $model->provider_id]), ['name' => 'Extra', 'endpoint' => 'extra'])->assertNotFound();
    $this->actingAs($intruder)->deleteJson(route('voice-models.destroy', ['provider' => $model->provider_id, 'model' => $model->id]))->assertNotFound();

    expect(VoiceModel::count())->toBe(1);
});

it('selects the assistant\'s voice model', function () {
    $assistantUser = AssistantUser::factory()->create();
    $model = VoiceModel::factory()->for(VoiceProvider::factory()->for($assistantUser->user), 'provider')->create();

    $this->actingAs($assistantUser->user)->putJson(route('settings.update', ['assistant' => $assistantUser->assistant_id]), [
        'tts_model_id' => $model->id,
    ])->assertSuccessful();

    expect(app(TtsManager::class)->selectedModel($assistantUser)?->id)->toBe($model->id);
});

it('refuses to select another user\'s voice model', function () {
    $assistantUser = AssistantUser::factory()->create();
    $foreignModel = VoiceModel::factory()->create();

    $this->actingAs($assistantUser->user)->putJson(route('settings.update', ['assistant' => $assistantUser->assistant_id]), [
        'tts_model_id' => $foreignModel->id,
    ])->assertUnprocessable()->assertJsonValidationErrors('tts_model_id');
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
