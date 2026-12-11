<?php

use App\Jobs\GenerateAvatarBackground;
use App\Models\Assistants\Pose;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;

uses(RefreshDatabase::class);

test('the /change-background command dispatches generation and replies in character for a 3D avatar assistant', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant('assistant', ['portrait_type' => 'avatar3d']);
    configureImageGenModel($user, $assistant, 'https://fake-image.test/generate');

    Queue::fake();

    Http::fake([
        'fake-llm.test/*' => Http::response(finalAnswerResponse('The scenery shifts around us as we arrive at the park.')),
    ]);

    $response = $this->actingAs($user)->postJson(
        route('conversations.sendMessage', ['assistant' => $assistant->id, 'conversation' => $conversation->id]),
        ['message' => ['content' => '/change-background a futuristic park']],
    );

    $response->assertSuccessful();
    expect($response->json('content'))->toBe('The scenery shifts around us as we arrive at the park.');

    Queue::assertPushed(GenerateAvatarBackground::class, function ($job) use ($conversation, $assistant) {
        return $job->conversation->is($conversation)
            && $job->assistantUser->assistant_id === $assistant->id
            && $job->description === 'a futuristic park';
    });
    Queue::assertPushed(GenerateAvatarBackground::class, 1);
});

test('the first user message being a background command dispatches only the command request', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant('assistant', [
        'portrait_type' => 'avatar3d',
        'opening_message' => '',
    ]);

    Queue::fake();

    Http::fake([
        'fake-llm.test/*' => Http::response(finalAnswerResponse('The scenery shifts around us.')),
    ]);

    $this->actingAs($user)->postJson(
        route('conversations.sendMessage', ['assistant' => $assistant->id, 'conversation' => $conversation->id]),
        ['message' => ['content' => '/change-background a futuristic park']],
    )->assertSuccessful();

    Queue::assertPushed(GenerateAvatarBackground::class, 1);
    Queue::assertPushed(GenerateAvatarBackground::class, fn ($job) => $job->description === 'a futuristic park');
});

test('an identified pose tag in the /change-background reaction is stripped from the saved and returned content', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant('assistant', ['portrait_type' => 'avatar3d']);
    configureImageGenModel($user, $assistant, 'https://fake-image.test/generate');
    Pose::factory()->create(['assistant_id' => $assistant->id, 'name' => 'greeting']);

    Queue::fake();

    Http::fake([
        'fake-llm.test/*' => Http::response(finalAnswerResponse('[pose: greeting] The scenery shifts around us as we arrive at the park.')),
    ]);

    $response = $this->actingAs($user)->postJson(
        route('conversations.sendMessage', ['assistant' => $assistant->id, 'conversation' => $conversation->id]),
        ['message' => ['content' => '/change-background a futuristic park']],
    );

    $response->assertSuccessful();
    expect($response->json('content'))->toBe('The scenery shifts around us as we arrive at the park.')
        ->and($response->json('pose'))->toBe('greeting');

    $assistantMessage = $conversation->messages()->where('role', 'assistant')->latest()->first();
    expect($assistantMessage->content)->toBe('The scenery shifts around us as we arrive at the park.');
    expect($assistantMessage->emotion)->toBeNull();
});

test('the /change-background command requires a description', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant('assistant', ['portrait_type' => 'avatar3d']);

    Queue::fake();

    $response = $this->actingAs($user)->postJson(
        route('conversations.sendMessage', ['assistant' => $assistant->id, 'conversation' => $conversation->id]),
        ['message' => ['content' => '/change-background']],
    );

    $response->assertStatus(422);
    Queue::assertNotPushed(GenerateAvatarBackground::class);
});

test('the /change-background command has no effect for a non-3D-avatar assistant and stores no message', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant('assistant');
    configureImageGenModel($user, $assistant, 'https://fake-image.test/generate');

    Queue::fake();

    $response = $this->actingAs($user)->postJson(
        route('conversations.sendMessage', ['assistant' => $assistant->id, 'conversation' => $conversation->id]),
        ['message' => ['content' => '/change-background a futuristic park']],
    );

    $response->assertStatus(422);
    Queue::assertNotPushed(GenerateAvatarBackground::class);
    expect($conversation->messages()->where('role', 'user')->exists())->toBeFalse();
});
