<?php

use App\Jobs\GenerateAvatarBackground;
use App\Models\Assistants\VrmFile;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;

uses(RefreshDatabase::class);

test('reopening a conversation with no cached background never regenerates on its own', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant('assistant', ['portrait_type' => 'avatar3d']);

    Queue::fake();

    $this->actingAs($user)->getJson(
        route('conversations.show', ['assistant' => $assistant->id, 'conversation' => $conversation->id])
    )->assertSuccessful();

    Queue::assertNotPushed(GenerateAvatarBackground::class);
});

test('reopening a conversation with an already-cached background does not regenerate', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant('assistant', ['portrait_type' => 'avatar3d']);

    Cache::put(GenerateAvatarBackground::cacheKeyFor($conversation->id), [
        'conversation_id' => $conversation->id,
        'floor_url' => 'https://example.test/floor.png',
        'surroundings_url' => 'https://example.test/surroundings.png',
        'source_description' => 'a bar',
        'generated_at' => now()->toIso8601String(),
    ], now()->addHour());

    Queue::fake();

    $this->actingAs($user)->getJson(
        route('conversations.show', ['assistant' => $assistant->id, 'conversation' => $conversation->id])
    )->assertSuccessful();

    Queue::assertNotPushed(GenerateAvatarBackground::class);
});

test('reopening a conversation during the failure cooldown does not regenerate', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant('assistant', ['portrait_type' => 'avatar3d']);

    Cache::put(GenerateAvatarBackground::failureKeyFor($conversation->id), true, now()->addMinutes(5));

    Queue::fake();

    $this->actingAs($user)->getJson(
        route('conversations.show', ['assistant' => $assistant->id, 'conversation' => $conversation->id])
    )->assertSuccessful();

    Queue::assertNotPushed(GenerateAvatarBackground::class);
});

test('loading an older page of messages does not trigger background generation', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant('assistant', ['portrait_type' => 'avatar3d']);
    $message = $conversation->messages()->create(['role' => 'user', 'content' => 'hi']);

    Queue::fake();

    $this->actingAs($user)->getJson(
        route('conversations.show', ['assistant' => $assistant->id, 'conversation' => $conversation->id]).'?before='.($message->id + 1)
    )->assertSuccessful();

    Queue::assertNotPushed(GenerateAvatarBackground::class);
});

test('a new conversation with a 3D avatar dispatches one background for the place of the opening message', function (string $openingMessage) {
    [$user, $assistant] = setUpAgentAssistant('assistant', [
        'portrait_type' => 'avatar3d',
        'opening_message' => $openingMessage,
    ]);
    $assistant->vrm()->save(VrmFile::factory()->make());

    Queue::fake();
    fakeTurn(finalAnswerResponse('Hello.'));

    $conversationId = $this->actingAs($user)->postJson(route('conversations.store', ['assistant' => $assistant->id]))
        ->assertCreated()
        ->json('id');

    $this->actingAs($user)->postJson(
        route('conversations.sendMessage', ['assistant' => $assistant->id, 'conversation' => $conversationId]),
        ['message' => ['content' => 'hey, where are we?']],
    )->assertSuccessful();

    Queue::assertPushed(GenerateAvatarBackground::class, 1);
    Queue::assertPushed(GenerateAvatarBackground::class, fn (GenerateAvatarBackground $job) => $job->conversation->id === $conversationId
        && str_contains($job->description, $openingMessage));
})->with([
    'with an opening message' => 'You enter The Space Bar.',
    'without an opening message' => '',
]);

test('a new conversation with a 3D avatar that has no model yet does not dispatch a background', function () {
    [$user, $assistant] = setUpAgentAssistant('assistant', ['portrait_type' => 'avatar3d']);

    Queue::fake();

    $this->actingAs($user)->postJson(route('conversations.store', ['assistant' => $assistant->id]))->assertCreated();

    Queue::assertNotPushed(GenerateAvatarBackground::class);
});

test('starting a conversation with a non-3D-avatar assistant never dispatches an initial background', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant('assistant');

    Queue::fake();
    fakeTurn(finalAnswerResponse('Hello.'));

    $storeResponse = $this->actingAs($user)->postJson(
        route('conversations.store', ['assistant' => $assistant->id])
    );
    $newConversationId = $storeResponse->json('id');

    $this->actingAs($user)->postJson(
        route('conversations.sendMessage', ['assistant' => $assistant->id, 'conversation' => $newConversationId]),
        ['message' => ['content' => 'hi there']],
    )->assertSuccessful();

    Queue::assertNotPushed(GenerateAvatarBackground::class);
});

test('a reply with no [scene: ...] tag never dispatches background regeneration', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant('assistant', ['portrait_type' => 'avatar3d']);

    Queue::fake();

    Http::fake([
        'fake-llm.test/*' => Http::response(finalAnswerResponse('Just a normal in-character reply.')),
    ]);

    $response = $this->actingAs($user)->postJson(
        route('conversations.sendMessage', ['assistant' => $assistant->id, 'conversation' => $conversation->id]),
        ['message' => ['content' => 'how are you?']],
    );

    $response->assertSuccessful();
    expect($response->json('content'))->toBe('Just a normal in-character reply.');

    Queue::assertNotPushed(GenerateAvatarBackground::class);
});

test('a non-3D-avatar assistant never has its reply parsed for a scene tag', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant('assistant');

    Queue::fake();

    Http::fake([
        'fake-llm.test/*' => Http::response(finalAnswerResponse('[scene: a coincidental bracket text] hello there')),
    ]);

    $response = $this->actingAs($user)->postJson(
        route('conversations.sendMessage', ['assistant' => $assistant->id, 'conversation' => $conversation->id]),
        ['message' => ['content' => 'hi']],
    );

    $response->assertSuccessful();
    Queue::assertNotPushed(GenerateAvatarBackground::class);
});
