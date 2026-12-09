<?php

use App\Models\Assistants\AssistantUser;
use App\Models\User;
use App\Models\Ai\VoiceModel;
use App\Models\Ai\VoiceProvider;
use App\Services\TtsProviders\TtsManager;
use Illuminate\Foundation\Testing\RefreshDatabase;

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

    $this->actingAs($user)->putJson(route('voice-providers.update', ['id' => $providerId]), [
        'name' => 'OpenAI Speech',
    ])->assertSuccessful()->assertJsonPath('name', 'OpenAI Speech');

    $this->actingAs($user)->deleteJson(route('voice-providers.destroy', ['id' => $providerId]))->assertSuccessful();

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

    $this->actingAs($user)->putJson(route('voice-models.update', ['provider' => $provider->id, 'model' => $modelId]), [
        'voices' => ['tara', 'leo'],
    ])->assertSuccessful();

    expect(VoiceModel::findOrFail($modelId)->voices)->toBe(['tara', 'leo']);

    $this->actingAs($user)->deleteJson(route('voice-models.destroy', ['provider' => $provider->id, 'model' => $modelId]))->assertSuccessful();

    expect(VoiceModel::count())->toBe(0);
});

it('hides another user\'s providers and models', function () {
    $owner = User::factory()->create();
    $intruder = User::factory()->create();
    $model = VoiceModel::factory()->for(VoiceProvider::factory()->for($owner), 'provider')->create();

    $this->actingAs($intruder)->getJson(route('voice-providers.index'))->assertSuccessful()->assertJsonCount(0);
    $this->actingAs($intruder)->putJson(route('voice-providers.update', ['id' => $model->provider_id]), ['name' => 'Taken'])->assertNotFound();
    $this->actingAs($intruder)->postJson(route('voice-models.store', ['provider' => $model->provider_id]), ['name' => 'Extra', 'endpoint' => 'extra'])->assertNotFound();
    $this->actingAs($intruder)->deleteJson(route('voice-models.destroy', ['provider' => $model->provider_id, 'model' => $model->id]))->assertNotFound();

    expect(VoiceModel::count())->toBe(1);
});

it('selects the assistant\'s voice model', function () {
    $assistantUser = AssistantUser::factory()->create();
    $model = VoiceModel::factory()->for(VoiceProvider::factory()->for($assistantUser->user), 'provider')->create();

    $this->actingAs($assistantUser->user)->putJson(route('settings.selectVoiceModel', ['assistant' => $assistantUser->assistant_id]), [
        'tts_model_id' => $model->id,
    ])->assertSuccessful();

    expect(app(TtsManager::class)->resolveVoiceModel($assistantUser)?->id)->toBe($model->id);
});

it('refuses to select another user\'s voice model', function () {
    $assistantUser = AssistantUser::factory()->create();
    $foreignModel = VoiceModel::factory()->create();

    $this->actingAs($assistantUser->user)->putJson(route('settings.selectVoiceModel', ['assistant' => $assistantUser->assistant_id]), [
        'tts_model_id' => $foreignModel->id,
    ])->assertUnprocessable()->assertJsonValidationErrors('tts_model_id');
});
