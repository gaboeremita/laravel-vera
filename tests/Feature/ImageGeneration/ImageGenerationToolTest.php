<?php

use App\Models\Assistants\AssistantUser;
use App\Services\AgentLoop\Tools\ImageGenerationTool;
use App\Services\ImageGenProviders\ImageGenerationService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;

uses(RefreshDatabase::class);

test('a single generate_image call produces an image message and completes the task', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant();

    Http::fake([
        'fake-llm.test/*' => Http::sequence()
            ->push(toolCallResponse('call_1', 'generate_image', ['prompt' => 'a cyberpunk cat']))
            ->push(finalAnswerResponse('a detailed, enhanced description of a cyberpunk cat'))
            ->push(finalAnswerResponse('Here is your cyberpunk cat!')),
        'openrouter.ai/*' => Http::response(imageGenHttpResponse()),
    ]);

    $response = $this->actingAs($user)->postJson(
        route('conversations.sendMessage', ['assistant' => $assistant->id, 'conversation' => $conversation->id]),
        ['message' => ['content' => 'show me a cyberpunk cat']],
    );

    $response->assertSuccessful();
    expect($response->json('content'))->toBe('Here is your cyberpunk cat!');

    $imageMessage = $conversation->messages()->where('role', 'assistant')->whereHas('image')->first();
    expect($imageMessage)->not->toBeNull();
    expect($imageMessage->content)->toBe('');

    expect($response->json('tool_calls.0.name'))->toBe('generate_image');
    expect($response->json('tool_calls.0.result.status'))->toBe('success');

    expect($response->json('tool_calls.0.result.image_url'))->toBe($imageMessage->image->url);
});

test('two generate_image calls in one task each produce their own independent image message', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant();

    Http::fake([
        'fake-llm.test/*' => Http::sequence()
            ->push(toolCallResponse('call_1', 'generate_image', ['prompt' => 'a cat']))
            ->push(finalAnswerResponse('a detailed, enhanced description of a cat'))
            ->push(toolCallResponse('call_2', 'generate_image', ['prompt' => 'a dog']))
            ->push(finalAnswerResponse('a detailed, enhanced description of a dog'))
            ->push(finalAnswerResponse('Here is your cat and dog!')),
        'openrouter.ai/*' => Http::sequence()
            ->push(imageGenHttpResponse('cat-bytes'))
            ->push(imageGenHttpResponse('dog-bytes')),
    ]);

    $response = $this->actingAs($user)->postJson(
        route('conversations.sendMessage', ['assistant' => $assistant->id, 'conversation' => $conversation->id]),
        ['message' => ['content' => 'show me a cat, then a dog']],
    );

    $response->assertSuccessful();
    expect($response->json('content'))->toBe('Here is your cat and dog!');

    $imageMessages = $conversation->messages()->where('role', 'assistant')->whereHas('image')->get();
    expect($imageMessages)->toHaveCount(2);
    expect($imageMessages->pluck('id')->unique())->toHaveCount(2);
    expect($imageMessages->pluck('image.id')->unique())->toHaveCount(2);
});

test('a generate_image call with an empty prompt is rejected without generating an image', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant();

    Http::fake([
        'fake-llm.test/*' => Http::sequence()
            ->push(toolCallResponse('call_1', 'generate_image', ['prompt' => '']))
            ->push(finalAnswerResponse('I need a description of what to generate.')),
        'openrouter.ai/*' => Http::response(imageGenHttpResponse()),
    ]);

    $response = $this->actingAs($user)->postJson(
        route('conversations.sendMessage', ['assistant' => $assistant->id, 'conversation' => $conversation->id]),
        ['message' => ['content' => 'generate an image']],
    );

    $response->assertSuccessful();
    expect($response->json('tool_calls.0.name'))->toBe('generate_image');
    expect($response->json('tool_calls.0.error'))->not->toBeNull();

    expect($conversation->messages()->where('role', 'assistant')->whereHas('image')->exists())->toBeFalse();
    expect(Http::recorded(fn ($request) => str_contains($request->url(), 'openrouter.ai')))->toHaveCount(0);
});

test('a failing image generation surfaces a clear failure instead of hanging', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant();

    Http::fake([
        'fake-llm.test/*' => Http::sequence()
            ->push(toolCallResponse('call_1', 'generate_image', ['prompt' => 'a cat']))
            ->push(finalAnswerResponse('a detailed, enhanced description of a cat'))
            ->push(finalAnswerResponse('Sorry, something went wrong generating that image.')),
        'openrouter.ai/*' => Http::response(['message' => 'upstream failure'], 502),
    ]);

    $response = $this->actingAs($user)->postJson(
        route('conversations.sendMessage', ['assistant' => $assistant->id, 'conversation' => $conversation->id]),
        ['message' => ['content' => 'show me a cat']],
    );

    $response->assertSuccessful();
    expect($response->json('content'))->toBe('Sorry, something went wrong generating that image.');
    expect($response->json('tool_calls.0.name'))->toBe('generate_image');
    expect($response->json('tool_calls.0.error'))->not->toBeNull();

    expect($conversation->messages()->where('role', 'assistant')->whereHas('image')->exists())->toBeFalse();

    // The paid provider is asked only once.
    expect(Http::recorded(fn ($request) => str_contains($request->url(), 'openrouter.ai')))->toHaveCount(1);
});

test('the tool and the manual command use the same per-assistant image-gen configuration', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant();
    configureImageGenModel($user, $assistant, 'https://custom-image-gen.test/images');

    Http::fake([
        'fake-llm.test/*' => Http::sequence()
            ->push(toolCallResponse('call_1', 'generate_image', ['prompt' => 'a fox']))
            ->push(finalAnswerResponse('a detailed, enhanced description of a fox'))
            ->push(finalAnswerResponse('Here is your fox!'))
            ->push(finalAnswerResponse('a detailed, enhanced description of a fox, again'))
            ->push(finalAnswerResponse('Here is another fox!')),
        'custom-image-gen.test/*' => Http::response(imageGenHttpResponse('shared-image-bytes')),
    ]);

    $this->actingAs($user)->postJson(
        route('conversations.sendMessage', ['assistant' => $assistant->id, 'conversation' => $conversation->id]),
        ['message' => ['content' => 'show me a fox']],
    )->assertSuccessful();

    $this->actingAs($user)->postJson(
        route('conversations.sendMessage', ['assistant' => $assistant->id, 'conversation' => $conversation->id]),
        ['message' => ['content' => '/create-image a fox']],
    )->assertSuccessful();

    Http::assertSentCount(7);
    expect(Http::recorded(fn ($request) => $request->url() === 'https://custom-image-gen.test/images'))->toHaveCount(2);
});

test('the image tool is not offered when image generation is not configured', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant();
    config(['ai.image_gen.url' => null]);

    Http::fake([
        'fake-llm.test/*' => Http::response(finalAnswerResponse('Just a normal reply.')),
    ]);

    $response = $this->actingAs($user)->postJson(
        route('conversations.sendMessage', ['assistant' => $assistant->id, 'conversation' => $conversation->id]),
        ['message' => ['content' => 'hello']],
    );

    $response->assertSuccessful();

    Http::assertSent(function ($request) {
        $toolNames = collect($request['tools'] ?? [])->pluck('function.name');

        return $toolNames->contains('get_current_datetime')
            && $toolNames->contains('basic_calculator')
            && ! $toolNames->contains('generate_image');
    });
});

test('the image tool is offered when a global default image-gen configuration exists', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant();

    Http::fake([
        'fake-llm.test/*' => Http::response(finalAnswerResponse('Just a normal reply.')),
    ]);

    $response = $this->actingAs($user)->postJson(
        route('conversations.sendMessage', ['assistant' => $assistant->id, 'conversation' => $conversation->id]),
        ['message' => ['content' => 'hello']],
    );

    $response->assertSuccessful();

    Http::assertSent(function ($request) {
        $toolNames = collect($request['tools'] ?? [])->pluck('function.name');

        return $toolNames->contains('generate_image');
    });
});

test('timeoutSeconds reflects the resolved per-assistant image-gen configuration, not just the global default', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant();
    $assistantUser = AssistantUser::where('user_id', $user->id)->where('assistant_id', $assistant->id)->firstOrFail();

    $service = app(ImageGenerationService::class);
    $defaultTool = new ImageGenerationTool($service, $assistantUser, $conversation);
    $defaultTimeout = $defaultTool->timeoutSeconds();

    expect($defaultTimeout)->toBe(config('ai.image_gen.timeout') + 30);

    configureImageGenModel($user, $assistant, 'https://custom-image-gen.test/images', timeout: 45);
    $customTool = new ImageGenerationTool($service, $assistantUser, $conversation);

    expect($customTool->timeoutSeconds())->toBe(75);
    expect($customTool->timeoutSeconds())->not->toBe($defaultTimeout);
});

test('retryAttempts is 1 — no retry — unlike the shared global default', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant();
    $assistantUser = AssistantUser::where('user_id', $user->id)->where('assistant_id', $assistant->id)->firstOrFail();

    $tool = new ImageGenerationTool(app(ImageGenerationService::class), $assistantUser, $conversation);

    expect($tool->retryAttempts())->toBe(1);
    expect(config('agent.tool_retry_attempts'))->toBeGreaterThan(1);
});
