<?php

use App\Contracts\EmbeddingProvider;
use App\Events\AvatarBackgroundStatusUpdated;
use App\Jobs\GenerateAvatarBackground;
use App\Models\Archives\Archive;
use App\Models\Archives\ArchiveEntry;
use App\Services\AvatarBackground\AvatarBackgroundService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;

uses(RefreshDatabase::class);

test('repeated requests for the active description dispatch only one job', function () {
    [, , $conversation] = setUpAgentAssistant('assistant', ['portrait_type' => 'avatar3d']);

    Queue::fake();

    GenerateAvatarBackground::dispatchFor($conversation->assistantUser(), $conversation, 'a futuristic park');
    GenerateAvatarBackground::dispatchFor($conversation->assistantUser(), $conversation, 'a futuristic park');

    Queue::assertPushed(GenerateAvatarBackground::class, 1);
});

test('each differing request immediately preempts the active one instead of waiting behind it', function () {
    [, , $conversation] = setUpAgentAssistant('assistant', ['portrait_type' => 'avatar3d']);

    Queue::fake();

    GenerateAvatarBackground::dispatchFor($conversation->assistantUser(), $conversation, 'a futuristic park');
    GenerateAvatarBackground::dispatchFor($conversation->assistantUser(), $conversation, 'a neon bar');
    GenerateAvatarBackground::dispatchFor($conversation->assistantUser(), $conversation, 'a penthouse');

    Queue::assertPushed(GenerateAvatarBackground::class, 3);
    expect(Cache::get(GenerateAvatarBackground::activeRequestKeyFor($conversation->id))['description'])
        ->toBe('a penthouse');
});

test('a job superseded mid-generation discards its result instead of caching it', function () {
    [, , $conversation] = setUpAgentAssistant('assistant', ['portrait_type' => 'avatar3d']);

    Queue::fake();

    GenerateAvatarBackground::dispatchFor($conversation->assistantUser(), $conversation, 'a futuristic park');
    $job = Queue::pushed(GenerateAvatarBackground::class)->first();

    $service = Mockery::mock(AvatarBackgroundService::class);
    $service->shouldReceive('generate')
        ->once()
        ->andReturnUsing(function () use ($conversation) {
            // A newer request comes in while this one is still generating.
            GenerateAvatarBackground::dispatchFor($conversation->assistantUser(), $conversation, 'a penthouse');

            return [
                'floor_url' => '/storage/park-floor.png',
                'surroundings_url' => '/storage/park-surroundings.png',
                'source_description' => 'a futuristic park',
            ];
        });

    $job->handle($service);

    expect(Cache::get(GenerateAvatarBackground::cacheKeyFor($conversation->id)))
        ->toBeNull()
        ->and(Cache::get(GenerateAvatarBackground::activeRequestKeyFor($conversation->id))['description'])
        ->toBe('a penthouse');
});

test('a stale queued request cannot run after a newer request becomes active', function () {
    [, , $conversation] = setUpAgentAssistant('assistant', ['portrait_type' => 'avatar3d']);

    Queue::fake();

    GenerateAvatarBackground::dispatchFor($conversation->assistantUser(), $conversation, 'a futuristic park');
    $staleJob = Queue::pushed(GenerateAvatarBackground::class)->first();

    Cache::put(GenerateAvatarBackground::activeRequestKeyFor($conversation->id), [
        'id' => 'newer-request',
        'description' => 'a penthouse',
    ], now()->addHour());

    $service = Mockery::mock(AvatarBackgroundService::class);
    $service->shouldNotReceive('generate');

    $staleJob->handle($service);

    expect(Cache::get(GenerateAvatarBackground::activeRequestKeyFor($conversation->id))['id'])
        ->toBe('newer-request');
});

test('legacy queued requests stop after one successfully generates a background', function () {
    [, , $conversation] = setUpAgentAssistant('assistant', ['portrait_type' => 'avatar3d']);

    $service = Mockery::mock(AvatarBackgroundService::class);
    $service->shouldReceive('generate')
        ->once()
        ->andReturn([
            'floor_url' => '/storage/park-floor.png',
            'surroundings_url' => '/storage/park-surroundings.png',
            'source_description' => 'a futuristic park',
        ]);

    $firstJob = new GenerateAvatarBackground($conversation->assistantUser(), $conversation, 'a futuristic park');
    $duplicateJob = new GenerateAvatarBackground($conversation->assistantUser(), $conversation, 'a futuristic park');

    $firstJob->handle($service);
    $duplicateJob->handle($service);

    expect(Cache::get(GenerateAvatarBackground::cacheKeyFor($conversation->id))['source_description'])
        ->toBe('a futuristic park');
});

test('starting and finishing a generation broadcasts a status update for the conversation', function () {
    [, , $conversation] = setUpAgentAssistant('assistant', ['portrait_type' => 'avatar3d']);

    Event::fake([AvatarBackgroundStatusUpdated::class]);
    Queue::fake();

    GenerateAvatarBackground::dispatchFor($conversation->assistantUser(), $conversation, 'a futuristic park');
    $job = Queue::pushed(GenerateAvatarBackground::class)->first();

    Event::assertDispatched(
        AvatarBackgroundStatusUpdated::class,
        fn (AvatarBackgroundStatusUpdated $event) => $event->conversationId === $conversation->id
            && $event->inProgress === true,
    );

    $service = Mockery::mock(AvatarBackgroundService::class);
    $service->shouldReceive('generate')->once()->andReturn([
        'floor_url' => '/storage/park-floor.png',
        'surroundings_url' => '/storage/park-surroundings.png',
        'source_description' => 'a futuristic park',
    ]);

    $job->handle($service);

    Event::assertDispatched(
        AvatarBackgroundStatusUpdated::class,
        fn (AvatarBackgroundStatusUpdated $event) => $event->conversationId === $conversation->id
            && $event->inProgress === false
            && $event->background['source_description'] === 'a futuristic park',
    );
});

test('a broadcast failure is logged and does not block generation from starting or completing', function () {
    [, , $conversation] = setUpAgentAssistant('assistant', ['portrait_type' => 'avatar3d']);

    Event::listen(AvatarBackgroundStatusUpdated::class, function () {
        throw new Exception('reverb is down');
    });
    Queue::fake();
    Log::spy();

    GenerateAvatarBackground::dispatchFor($conversation->assistantUser(), $conversation, 'a futuristic park');
    $job = Queue::pushed(GenerateAvatarBackground::class)->first();

    expect(Cache::get(GenerateAvatarBackground::activeRequestKeyFor($conversation->id))['description'])
        ->toBe('a futuristic park');

    $service = Mockery::mock(AvatarBackgroundService::class);
    $service->shouldReceive('generate')->once()->andReturn([
        'floor_url' => '/storage/park-floor.png',
        'surroundings_url' => '/storage/park-surroundings.png',
        'source_description' => 'a futuristic park',
    ]);

    $job->handle($service);

    expect(Cache::get(GenerateAvatarBackground::cacheKeyFor($conversation->id))['source_description'])
        ->toBe('a futuristic park')
        ->and(Cache::get(GenerateAvatarBackground::activeRequestKeyFor($conversation->id)))
        ->toBeNull();

    Log::shouldHaveReceived('warning')->withArgs(function ($message) {
        return str_contains($message, 'Failed to broadcast avatar background status.');
    })->times(3);
});

test('the database retry window exceeds the background job timeout', function () {
    expect(config('queue.connections.database.retry_after'))
        ->toBeGreaterThan(GenerateAvatarBackground::TIMEOUT_SECONDS);
});

test('the floor and surroundings images stay correctly paired with the prompts that produced them', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant('assistant', ['portrait_type' => 'avatar3d']);
    configureImageGenModel($user, $assistant, 'https://fake-image.test/generate');

    Http::fake([
        'fake-llm.test/*' => Http::response(finalAnswerResponse("FLOOR: FLOOR_MARKER a tiled stone floor\nSURROUNDINGS: SURROUNDINGS_MARKER a wide plaza")),
        'fake-image.test/*' => function ($request) {
            $prompt = $request['prompt'] ?? '';
            $marker = str_contains($prompt, 'FLOOR_MARKER') ? 'floor-image-bytes' : 'surroundings-image-bytes';

            return Http::response(imageGenHttpResponse($marker));
        },
    ]);

    GenerateAvatarBackground::dispatchFor($conversation->assistantUser(), $conversation, 'a plaza');

    $background = Cache::get(GenerateAvatarBackground::cacheKeyFor($conversation->id));
    expect($background)->not->toBeNull();

    $floorPath = parse_url($background['floor_url'], PHP_URL_PATH);
    $surroundingsPath = parse_url($background['surroundings_url'], PHP_URL_PATH);
    $floorRelative = preg_replace('#^.*/storage/#', '', $floorPath);
    $surroundingsRelative = preg_replace('#^.*/storage/#', '', $surroundingsPath);

    expect(Storage::disk('public')->get($floorRelative))->toBe('floor-image-bytes');
    expect(Storage::disk('public')->get($surroundingsRelative))->toBe('surroundings-image-bytes');
});

test('a multi-line, multi-paragraph LLM response is parsed into full floor and surroundings prompts', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant('assistant', ['portrait_type' => 'avatar3d']);
    configureImageGenModel($user, $assistant, 'https://fake-image.test/generate');

    $llmResponse = <<<'TEXT'
        FLOOR:
        Polished marble tile, pale grey with faint gold veining.
        Photographed straight down, filling the frame edge to edge.

        SURROUNDINGS:
        A grand ballroom with tall arched windows and chandeliers.
        Warm evening light spills across the room.
        TEXT;

    Http::fake([
        'fake-llm.test/*' => Http::response(finalAnswerResponse($llmResponse)),
        'fake-image.test/*' => Http::response(imageGenHttpResponse()),
    ]);

    GenerateAvatarBackground::dispatchFor($conversation->assistantUser(), $conversation, 'a ballroom');

    Http::assertSent(function ($request) {
        return $request->url() === 'https://fake-image.test/generate'
            && str_contains($request['prompt'] ?? '', 'marble tile')
            && str_contains($request['prompt'] ?? '', 'Photographed straight down');
    });

    Http::assertSent(function ($request) {
        return $request->url() === 'https://fake-image.test/generate'
            && str_contains($request['prompt'] ?? '', 'chandeliers')
            && str_contains($request['prompt'] ?? '', 'Warm evening light');
    });
});

test('a requested location matching an archive entry grounds the generated prompts in its documented details', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant('assistant', ['portrait_type' => 'avatar3d']);
    configureImageGenModel($user, $assistant, 'https://fake-image.test/generate');

    $archive = Archive::factory()->create(['user_id' => $user->id]);
    $assistant->update(['archive_id' => $archive->id]);

    $embedding = array_fill(0, 768, 0.5);

    ArchiveEntry::factory()->create([
        'archive_id' => $archive->id,
        'title' => 'The Neon Bar',
        'content' => 'Red neon signage, rain-slicked street outside, jazz playing softly.',
        'embedding' => $embedding,
    ]);

    $this->mock(EmbeddingProvider::class)
        ->shouldReceive('embed')
        ->andReturn($embedding);

    Http::fake([
        'fake-llm.test/*' => Http::response(finalAnswerResponse("FLOOR: wet reflective pavement with red neon glow\nSURROUNDINGS: a rain-slicked street lined with neon signage, jazz atmosphere")),
        'fake-image.test/*' => Http::response(imageGenHttpResponse()),
    ]);

    GenerateAvatarBackground::dispatch($conversation->assistantUser(), $conversation, 'the neon bar');

    Http::assertSent(function ($request) {
        if ($request->url() !== 'https://fake-llm.test/chat/completions') {
            return true;
        }

        $systemContent = collect($request['messages'] ?? [])->firstWhere('role', 'system')['content'] ?? '';

        return str_contains($systemContent, 'Red neon signage')
            && str_contains($systemContent, 'The Neon Bar');
    });

    $background = Cache::get(GenerateAvatarBackground::cacheKeyFor($conversation->id));
    expect($background)->not->toBeNull();
    expect($background['floor_url'])->toBeString();
    expect($background['surroundings_url'])->toBeString();
});

test('a provider failure leaves the previous background cache entry untouched and never surfaces to the caller', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant('assistant', ['portrait_type' => 'avatar3d']);
    configureImageGenModel($user, $assistant, 'https://fake-image.test/generate');

    $previous = [
        'conversation_id' => $conversation->id,
        'floor_url' => 'https://example.test/old-floor.png',
        'surroundings_url' => 'https://example.test/old-surroundings.png',
        'source_description' => 'a bar',
        'generated_at' => now()->toIso8601String(),
    ];
    Cache::put(GenerateAvatarBackground::cacheKeyFor($conversation->id), $previous, now()->addHour());

    Http::fake([
        'fake-llm.test/*' => Http::response(finalAnswerResponse("FLOOR: x\nSURROUNDINGS: y")),
        'fake-image.test/*' => Http::response(['error' => 'boom'], 500),
    ]);

    Log::spy();

    $conversationUser = $conversation->assistantUser();

    GenerateAvatarBackground::dispatchFor($conversationUser, $conversation, 'a futuristic park');

    expect(Cache::get(GenerateAvatarBackground::cacheKeyFor($conversation->id)))->toBe($previous);
    expect(Cache::get(GenerateAvatarBackground::progressKeyFor($conversation->id)))->toBeNull();

    Log::shouldHaveReceived('error')->withArgs(function ($message) {
        return str_contains($message, 'Failed to generate avatar background');
    })->once();
});

test('a provider failure with no previous background leaves the conversation without one, without raising an error to the user', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant('assistant', ['portrait_type' => 'avatar3d']);
    configureImageGenModel($user, $assistant, 'https://fake-image.test/generate');

    Http::fake([
        'fake-llm.test/*' => Http::response(finalAnswerResponse("FLOOR: x\nSURROUNDINGS: y")),
        'fake-image.test/*' => Http::response(['error' => 'boom'], 500),
    ]);

    GenerateAvatarBackground::dispatchFor($conversation->assistantUser(), $conversation, 'a futuristic park');

    expect(Cache::get(GenerateAvatarBackground::cacheKeyFor($conversation->id)))->toBeNull();
});
