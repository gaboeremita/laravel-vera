<?php

use App\Models\Ai\AiModel;
use App\Models\Ai\AiProvider;
use App\Models\Ai\ImageGenModel;
use App\Models\Ai\ImageGenProvider;
use App\Models\Ai\VideoGenModel;
use App\Models\Ai\VideoGenProvider;
use App\Models\Ai\VoiceModel;
use App\Models\Ai\VoiceProvider;
use App\Models\Assistants\AssistantUser;
use App\Models\Settings;
use App\Models\User;
use App\Services\ImageGenProviders\ImageGenManager;
use App\Services\LlmProviders\LlmManager;
use App\Services\TtsProviders\TtsManager;
use App\Services\VideoGenProviders\VideoGenManager;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Log;

uses(RefreshDatabase::class);

/**
 * What sets each provider type apart, as dataset rows for the named types.
 *
 * @return array<string, array{0: array<string, string>}>
 */
function providerTypes(string ...$names): array
{
    $types = [
        'llm' => [
            'routes' => 'ai',
            'format' => 'anthropic',
            'provider' => AiProvider::class,
            'model' => AiModel::class,
            'manager' => LlmManager::class,
            'config' => 'ai.default',
            'setting' => 'ai_model_id',
        ],
        'voice' => [
            'routes' => 'voice',
            'format' => 'deepgram',
            'provider' => VoiceProvider::class,
            'model' => VoiceModel::class,
            'manager' => TtsManager::class,
            'config' => 'ai.tts',
            'setting' => 'tts_model_id',
        ],
        'image' => [
            'routes' => 'image-gen',
            'format' => 'openai_compatible',
            'provider' => ImageGenProvider::class,
            'model' => ImageGenModel::class,
            'manager' => ImageGenManager::class,
            'config' => 'ai.image_gen',
            'setting' => 'image_gen_model_id',
        ],
        'video' => [
            'routes' => 'video-gen',
            'format' => 'openrouter',
            'provider' => VideoGenProvider::class,
            'model' => VideoGenModel::class,
            'manager' => VideoGenManager::class,
            'config' => 'ai.video_gen',
            'setting' => 'video_gen_model_id',
        ],
    ];

    return array_map(fn (array $type) => [$type], $names === [] ? $types : array_intersect_key($types, array_flip($names)));
}

function configureFallbackModel(array $type): void
{
    config()->set("{$type['config']}.url", 'https://fallback.test/v1');
    config()->set("{$type['config']}.key", 'fallback-key');
    config()->set("{$type['config']}.model", 'fallback-model');
}

it('creates a provider without returning its key', function (array $type) {
    $user = User::factory()->create();

    $response = $this->actingAs($user)->postJson(route("{$type['routes']}-providers.store"), [
        'name' => 'My Provider',
        'url' => 'https://provider.test/v1',
        'api_key' => 'secret-key',
        'format' => $type['format'],
    ]);

    $response->assertCreated()->assertJsonMissingPath('api_key')->assertJsonPath('has_key', true);
    expect($type['provider']::sole())
        ->user_id->toBe($user->id)
        ->name->toBe('My Provider')
        ->url->toBe('https://provider.test/v1')
        ->api_key->toBe('secret-key')
        ->format->value->toBe($type['format']);
})->with(providerTypes());

it('creates a provider that needs no key', function (array $type) {
    $this->actingAs(User::factory()->create())->postJson(route("{$type['routes']}-providers.store"), [
        'name' => 'Local Provider',
        'url' => 'http://127.0.0.1:5005/v1',
        'api_key' => '',
        'format' => $type['format'],
    ])->assertCreated()->assertJsonPath('has_key', false);
})->with(providerTypes());

it('rejects a provider without a name, address or known format', function (array $type) {
    $this->actingAs(User::factory()->create())->postJson(route("{$type['routes']}-providers.store"), [
        'format' => 'unknown',
    ])->assertUnprocessable()->assertJsonValidationErrors(['name', 'url', 'format']);

    expect($type['provider']::count())->toBe(0);
})->with(providerTypes());

it('lists the user\'s providers with their models and without their keys', function (array $type) {
    $user = User::factory()->create();
    $model = $type['model']::factory()->for($type['provider']::factory()->for($user), 'provider')->create();

    $this->actingAs($user)->getJson(route("{$type['routes']}-providers.index"))
        ->assertSuccessful()
        ->assertJsonCount(1)
        ->assertJsonPath('0.id', $model->provider_id)
        ->assertJsonPath('0.has_key', true)
        ->assertJsonPath('0.models.0.id', $model->id)
        ->assertJsonMissingPath('0.api_key');
})->with(providerTypes());

it('lists providers and their models in the order they were created, also after an update', function (array $type) {
    $user = User::factory()->create();
    [$firstProvider, $secondProvider] = $type['provider']::factory()->count(2)->for($user)->create();
    [$firstModel, $secondModel] = $type['model']::factory()->count(2)->for($firstProvider, 'provider')->create();
    $firstModel->update(['name' => 'Renamed']);
    $firstProvider->update(['name' => 'Renamed']);

    $providers = $this->actingAs($user)->getJson(route("{$type['routes']}-providers.index"))->assertSuccessful()->json();

    expect(array_column($providers, 'id'))->toBe([$firstProvider->id, $secondProvider->id])
        ->and(array_column($providers[0]['models'], 'id'))->toBe([$firstModel->id, $secondModel->id]);
})->with(providerTypes());

it('updates a provider and keeps the saved key when none is sent', function (array $type) {
    $user = User::factory()->create();
    $provider = $type['provider']::factory()->for($user)->create(['api_key' => 'secret-key']);

    $this->actingAs($user)->patchJson(route("{$type['routes']}-providers.update", ['provider' => $provider->id]), [
        'name' => 'Renamed',
        'format' => $type['format'],
    ])->assertSuccessful()->assertJsonPath('name', 'Renamed');

    expect($provider->fresh())
        ->name->toBe('Renamed')
        ->api_key->toBe('secret-key')
        ->format->value->toBe($type['format']);
})->with(providerTypes());

it('deletes a provider and its models', function (array $type) {
    $provider = $type['provider']::factory()->create();
    $model = $type['model']::factory()->for($provider, 'provider')->create();

    $this->actingAs($provider->user)->deleteJson(route("{$type['routes']}-providers.destroy", ['provider' => $provider->id]))->assertSuccessful();

    $this->assertModelMissing($provider);
    $this->assertModelMissing($model);
})->with(providerTypes());

it('creates a model under a provider', function (array $type) {
    $user = User::factory()->create();
    $provider = $type['provider']::factory()->for($user)->create();

    $this->actingAs($user)->postJson(route("{$type['routes']}-models.store", ['provider' => $provider->id]), [
        'name' => 'My Model',
        'endpoint' => 'vendor/my-model',
        'config' => ['timeout' => 45],
    ])->assertCreated();

    expect($type['model']::sole())
        ->provider_id->toBe($provider->id)
        ->name->toBe('My Model')
        ->endpoint->toBe('vendor/my-model')
        ->config->toBe(['timeout' => 45]);
})->with(providerTypes());

it('rejects a model without a name or endpoint', function (array $type) {
    $user = User::factory()->create();
    $provider = $type['provider']::factory()->for($user)->create();

    $this->actingAs($user)->postJson(route("{$type['routes']}-models.store", ['provider' => $provider->id]), [])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['name', 'endpoint']);

    expect($type['model']::count())->toBe(0);
})->with(providerTypes());

it('rejects a model setting that the provider does not define', function (array $type) {
    $user = User::factory()->create();
    $provider = $type['provider']::factory()->for($user)->create([
        'config_schema' => [['name' => 'timeout', 'type' => 'integer']],
    ]);

    $this->actingAs($user)->postJson(route("{$type['routes']}-models.store", ['provider' => $provider->id]), [
        'name' => 'My Model',
        'endpoint' => 'vendor/my-model',
        'config' => ['unknown' => true],
    ])->assertUnprocessable()->assertJsonValidationErrors(['config' => 'The config.unknown field is not allowed.']);
})->with(providerTypes('llm', 'image', 'video'));

it('saves the prompt and extra settings of a generation model', function (array $type) {
    $user = User::factory()->create();
    $provider = $type['provider']::factory()->for($user)->create();

    $this->actingAs($user)->postJson(route("{$type['routes']}-models.store", ['provider' => $provider->id]), [
        'name' => 'My Model',
        'endpoint' => 'vendor/my-model',
        'prompt' => 'Use short sentences.',
        'additional_config' => ['seed' => 7],
    ])->assertCreated()->assertJsonPath('prompt', 'Use short sentences.');

    expect($type['model']::sole())
        ->prompt->toBe('Use short sentences.')
        ->additional_config->toBe(['seed' => 7]);
})->with(providerTypes('image', 'video'));

it('updates only the model fields it is sent', function (array $type) {
    $user = User::factory()->create();
    $model = $type['model']::factory()->for($type['provider']::factory()->for($user), 'provider')->create(['endpoint' => 'vendor/old']);

    $this->actingAs($user)->patchJson(route("{$type['routes']}-models.update", ['provider' => $model->provider_id, 'model' => $model->id]), [
        'name' => 'Renamed',
        'config' => ['timeout' => 90],
    ])->assertSuccessful();

    expect($model->fresh())
        ->name->toBe('Renamed')
        ->endpoint->toBe('vendor/old')
        ->config->toBe(['timeout' => 90]);
})->with(providerTypes());

it('deletes a model and keeps its provider', function (array $type) {
    $user = User::factory()->create();
    $model = $type['model']::factory()->for($type['provider']::factory()->for($user), 'provider')->create();

    $this->actingAs($user)->deleteJson(route("{$type['routes']}-models.destroy", ['provider' => $model->provider_id, 'model' => $model->id]))->assertSuccessful();

    $this->assertModelMissing($model);
    $this->assertModelExists($model->provider);
})->with(providerTypes());

it('returns 404 for another user\'s providers and models', function (array $type) {
    $model = $type['model']::factory()->create(['name' => 'Original']);
    $providerRoute = ['provider' => $model->provider_id];
    $modelRoute = ['provider' => $model->provider_id, 'model' => $model->id];
    $this->actingAs(User::factory()->create());

    $this->getJson(route("{$type['routes']}-providers.index"))->assertSuccessful()->assertJsonCount(0);
    $this->patchJson(route("{$type['routes']}-providers.update", $providerRoute), ['name' => 'Taken'])->assertNotFound();
    $this->deleteJson(route("{$type['routes']}-providers.destroy", $providerRoute))->assertNotFound();
    $this->postJson(route("{$type['routes']}-models.store", ['provider' => $model->provider_id]), ['name' => 'Extra', 'endpoint' => 'extra'])->assertNotFound();
    $this->patchJson(route("{$type['routes']}-models.update", $modelRoute), ['name' => 'Taken'])->assertNotFound();
    $this->deleteJson(route("{$type['routes']}-models.destroy", $modelRoute))->assertNotFound();

    expect($type['model']::sole()->name)->toBe('Original');
})->with(providerTypes());

it('uses the model selected for the assistant', function (array $type) {
    configureFallbackModel($type);
    $assistantUser = AssistantUser::factory()->create();
    $model = $type['model']::factory()->for($type['provider']::factory()->for($assistantUser->user), 'provider')->create();

    $this->actingAs($assistantUser->user)->putJson(route('settings.update', ['assistant' => $assistantUser->assistant_id]), [
        $type['setting'] => $model->id,
    ])->assertSuccessful()->assertJsonPath($type['setting'], $model->id);

    $this->getJson(route('settings.show', ['assistant' => $assistantUser->assistant_id]))
        ->assertSuccessful()
        ->assertJsonPath($type['setting'], $model->id);

    $manager = app($type['manager']);
    expect($manager->forAssistantUser($assistantUser))
        ->toEqual($manager->forModel($model->fresh()))
        ->not->toEqual($manager->forModel(null));
})->with(providerTypes());

it('uses the configured model after the selection is cleared', function (array $type) {
    configureFallbackModel($type);
    $assistantUser = AssistantUser::factory()->create();
    $model = $type['model']::factory()->for($type['provider']::factory()->for($assistantUser->user), 'provider')->create();
    Settings::create([
        'user_id' => $assistantUser->user_id,
        'assistant_id' => $assistantUser->assistant_id,
        'data' => [$type['setting'] => $model->id],
    ]);

    $this->actingAs($assistantUser->user)->putJson(route('settings.update', ['assistant' => $assistantUser->assistant_id]), [
        $type['setting'] => null,
    ])->assertSuccessful()->assertJsonPath($type['setting'], null);

    $manager = app($type['manager']);
    expect($manager->forAssistantUser($assistantUser))->toEqual($manager->forModel(null));
})->with(providerTypes());

it('keeps the assistant\'s other settings when a model is selected', function (array $type) {
    $assistantUser = AssistantUser::factory()->create();
    $model = $type['model']::factory()->for($type['provider']::factory()->for($assistantUser->user), 'provider')->create();
    $settings = Settings::create([
        'user_id' => $assistantUser->user_id,
        'assistant_id' => $assistantUser->assistant_id,
        'data' => ['theme' => 'default', 'tts_voice' => 'tara'],
    ]);

    $this->actingAs($assistantUser->user)->putJson(route('settings.update', ['assistant' => $assistantUser->assistant_id]), [
        $type['setting'] => $model->id,
    ])->assertSuccessful();

    expect($settings->fresh()->data)->toEqual(['theme' => 'default', 'tts_voice' => 'tara', $type['setting'] => $model->id]);
})->with(providerTypes());

it('refuses to select another user\'s model', function (array $type) {
    $assistantUser = AssistantUser::factory()->create();
    $foreignModel = $type['model']::factory()->create();

    $this->actingAs($assistantUser->user)->putJson(route('settings.update', ['assistant' => $assistantUser->assistant_id]), [
        $type['setting'] => $foreignModel->id,
    ])->assertUnprocessable()->assertJsonValidationErrors($type['setting']);

    expect(Settings::count())->toBe(0);
})->with(providerTypes());

it('uses the configured model and logs a warning when the selected one is deleted', function (array $type) {
    configureFallbackModel($type);
    $assistantUser = AssistantUser::factory()->create();
    $model = $type['model']::factory()->for($type['provider']::factory()->for($assistantUser->user), 'provider')->create();
    $this->actingAs($assistantUser->user)->putJson(route('settings.update', ['assistant' => $assistantUser->assistant_id]), [
        $type['setting'] => $model->id,
    ])->assertSuccessful();
    $this->deleteJson(route("{$type['routes']}-models.destroy", ['provider' => $model->provider_id, 'model' => $model->id]))->assertSuccessful();
    Log::spy();

    $client = app($type['manager'])->forAssistantUser($assistantUser);

    expect($client)->toEqual(app($type['manager'])->forModel(null));
    Log::shouldHaveReceived('warning')->once()->withArgs(fn (string $message, array $context) => $context === [
        'setting' => $type['setting'],
        'model_id' => $model->id,
        'user_id' => $assistantUser->user_id,
        'assistant_id' => $assistantUser->assistant_id,
    ]);
})->with(providerTypes());

it('never uses another user\'s model, even when it is the one saved', function (array $type) {
    configureFallbackModel($type);
    $assistantUser = AssistantUser::factory()->create();
    $assistantUser->saveSettings([$type['setting'] => $type['model']::factory()->create()->id]);

    expect(app($type['manager'])->selectedModel($assistantUser))->toBeNull();
})->with(providerTypes());

it('returns 404 when selecting a model for an assistant the user doesn\'t have', function (array $type) {
    $user = User::factory()->create();
    $model = $type['model']::factory()->for($type['provider']::factory()->for($user), 'provider')->create();

    $this->actingAs($user)->putJson(route('settings.update', ['assistant' => AssistantUser::factory()->create()->assistant_id]), [
        $type['setting'] => $model->id,
    ])->assertNotFound();

    expect(Settings::count())->toBe(0);
})->with(providerTypes());

it('throws when no model is selected and no fallback is configured', function (array $type) {
    config()->set($type['config'], null);

    expect(fn () => app($type['manager'])->forAssistantUser(AssistantUser::factory()->create()))->toThrow(InvalidArgumentException::class);
})->with(providerTypes());
