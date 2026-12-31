<?php

use App\Models\Ai\AiModel;
use App\Models\Ai\AiProvider;
use App\Models\Assistants\Assistant;
use App\Models\Assistants\AssistantUser;
use App\Models\Settings;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

test('supports_tools can be set when creating a model', function () {
    $user = User::factory()->create();
    $provider = AiProvider::create([
        'user_id' => $user->id,
        'name' => 'Test Provider',
        'url' => 'https://example.test',
        'config_schema' => [],
        'format' => 'generic',
    ]);

    $response = $this->actingAs($user)->postJson(
        route('ai-models.store', ['provider' => $provider->id]),
        ['name' => 'Test Model', 'endpoint' => 'test/model', 'supports_tools' => true],
    );

    $response->assertCreated();
    expect(AiModel::first()->supports_tools)->toBeTrue();
});

test('supports_tools can be toggled when updating a model', function () {
    $user = User::factory()->create();
    $provider = AiProvider::create([
        'user_id' => $user->id,
        'name' => 'Test Provider',
        'url' => 'https://example.test',
        'config_schema' => [],
        'format' => 'generic',
    ]);
    $model = AiModel::create([
        'provider_id' => $provider->id,
        'name' => 'Test Model',
        'endpoint' => 'test/model',
        'config' => [],
        'supports_tools' => false,
    ]);

    $response = $this->actingAs($user)->patchJson(
        route('ai-models.update', ['provider' => $provider->id, 'model' => $model->id]),
        ['supports_tools' => true],
    );

    $response->assertSuccessful();
    expect($model->refresh()->supports_tools)->toBeTrue();
});

test('an agent-mode assistant refuses a model without tool calling', function () {
    $assistantUser = AssistantUser::factory()->for(Assistant::factory()->state(['mode' => 'agent']))->create();
    $model = AiModel::factory()->for(AiProvider::factory()->for($assistantUser->user), 'provider')->create(['supports_tools' => false]);

    $this->actingAs($assistantUser->user)->putJson(route('settings.update', ['assistant' => $assistantUser->assistant_id]), [
        'ai_model_id' => $model->id,
    ])->assertUnprocessable()->assertJsonPath('message', 'This assistant is in agent mode and requires a model that supports tool-calling.');

    expect(Settings::count())->toBe(0);
});

test('subagents and the reviewer refuse a model without tool calling', function (string $setting, string $message) {
    $assistantUser = AssistantUser::factory()->for(Assistant::factory()->state(['mode' => 'agent']))->create();
    $model = AiModel::factory()->for(AiProvider::factory()->for($assistantUser->user), 'provider')->create(['supports_tools' => false]);

    $this->actingAs($assistantUser->user)->putJson(route('settings.update', ['assistant' => $assistantUser->assistant_id]), [
        $setting => $model->id,
    ])->assertUnprocessable()->assertJsonPath('message', $message);

    expect(Settings::count())->toBe(0);
})->with([
    'subagents' => ['subagents_model_id', 'Subagents require a model that supports tool-calling.'],
    'reviewer' => ['reviewer_model_id', 'The reviewer requires a model that supports tool-calling.'],
]);
