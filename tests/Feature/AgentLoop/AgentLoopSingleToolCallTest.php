<?php

use App\Contracts\LlmProvider;
use App\DTOs\LlmResponse;
use App\Models\Ai\AiModel;
use App\Services\AgentLoop\AgentLoopRunner;
use App\Services\AgentLoop\Tools\BasicCalculatorTool;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;

uses(RefreshDatabase::class);

test('a single get_current_datetime call is incorporated into the final answer', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant();

    Http::fake([
        'fake-llm.test/*' => Http::sequence()
            ->push(toolCallResponse('call_1', 'get_current_datetime', []))
            ->push(finalAnswerResponse('Today is a great day.')),
    ]);

    $response = $this->actingAs($user)->postJson(
        route('conversations.sendMessage', ['assistant' => $assistant->id, 'id' => $conversation->id]),
        ['message' => ['content' => 'What is today\'s date?']],
    );

    $response->assertSuccessful();
    expect($response->json('content'))->toBe('Today is a great day.');

    $toolCallMessage = $conversation->messages()->where('role', 'tool_call')->first();
    expect($toolCallMessage)->not->toBeNull();
    expect($toolCallMessage->tool_calls[0]['name'])->toBe('get_current_datetime');

    // The response carries a session-only summary the frontend attaches to this
    // message locally (FR-010a) — separate from the persisted tool_call row above.
    expect($response->json('tool_calls'))->toHaveCount(1);
    expect($response->json('tool_calls.0.name'))->toBe('get_current_datetime');
});

test('a single basic_calculator call is incorporated into the final answer', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant();

    Http::fake([
        'fake-llm.test/*' => Http::sequence()
            ->push(toolCallResponse('call_1', 'basic_calculator', ['expression' => '78 * 3']))
            ->push(finalAnswerResponse('78 times 3 is 234.')),
    ]);

    $response = $this->actingAs($user)->postJson(
        route('conversations.sendMessage', ['assistant' => $assistant->id, 'id' => $conversation->id]),
        ['message' => ['content' => 'What is 78 times 3?']],
    );

    $response->assertSuccessful();
    expect($response->json('content'))->toBe('78 times 3 is 234.');
});

test('a task needing no tool is answered directly', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant();

    Http::fake([
        'fake-llm.test/*' => Http::response(finalAnswerResponse('I think pineapple on pizza is fine.')),
    ]);

    $response = $this->actingAs($user)->postJson(
        route('conversations.sendMessage', ['assistant' => $assistant->id, 'id' => $conversation->id]),
        ['message' => ['content' => 'What do you think about pineapple on pizza?']],
    );

    $response->assertSuccessful();
    expect($response->json('content'))->toBe('I think pineapple on pizza is fine.');

    Http::assertSentCount(1);
});

test('a non-agent-mode assistant is entirely unaffected', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant(mode: 'assistant');

    Http::fake([
        'fake-llm.test/*' => Http::response(finalAnswerResponse('Just a normal reply.')),
    ]);

    $response = $this->actingAs($user)->postJson(
        route('conversations.sendMessage', ['assistant' => $assistant->id, 'id' => $conversation->id]),
        ['message' => ['content' => 'Hello']],
    );

    $response->assertSuccessful();
    expect($response->json('content'))->toBe('Just a normal reply.');

    Http::assertSentCount(1);
    expect($conversation->messages()->whereNotNull('tool_calls')->exists())->toBeFalse();
    expect($response->json('tool_calls'))->toBeNull();
});

test('thinking from every agent loop step is saved on the reply and returned', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant();
    AiModel::query()->update(['thinking_key' => 'reasoning']);

    $toolStep = toolCallResponse('call_1', 'get_current_datetime', []);
    $toolStep['choices'][0]['message']['reasoning'] = 'Check the date before answering.';
    $finalStep = finalAnswerResponse('Today is a great day.');
    $finalStep['choices'][0]['message']['reasoning'] = 'Now answer with the date.';

    Http::fake([
        'fake-llm.test/*' => Http::sequence()->push($toolStep)->push($finalStep),
    ]);

    $response = $this->actingAs($user)->postJson(
        route('conversations.sendMessage', ['assistant' => $assistant->id, 'id' => $conversation->id]),
        ['message' => ['content' => 'What is today\'s date?']],
    );

    $expectedThinking = "Check the date before answering.\n\nNow answer with the date.";

    $response->assertSuccessful();
    expect($response->json('thinking'))->toBe($expectedThinking);
    expect($conversation->messages()->where('role', 'assistant')->latest('id')->first()->thinking)->toBe($expectedThinking);
});

test('the tool calls of a reply are saved on it and come back when the conversation is loaded', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant();

    Http::fake([
        'fake-llm.test/*' => Http::sequence()
            ->push(toolCallResponse('call_1', 'get_current_datetime', []))
            ->push(finalAnswerResponse('Today is a great day.')),
    ]);

    $this->actingAs($user)->postJson(
        route('conversations.sendMessage', ['assistant' => $assistant->id, 'id' => $conversation->id]),
        ['message' => ['content' => 'What is today\'s date?']],
    )->assertSuccessful();

    $reply = collect($this->actingAs($user)->getJson(
        route('conversations.show', ['assistant' => $assistant->id, 'id' => $conversation->id]),
    )->assertSuccessful()->json('messages'))->firstWhere('role', 'assistant');

    expect($reply['tool_calls'])->toHaveCount(1);
    expect($reply['tool_calls'][0]['name'])->toBe('get_current_datetime');
});

test('every request of the loop carries the options it is given', function () {
    [, $assistant, $conversation] = setUpAgentAssistant();
    $provider = Mockery::mock(LlmProvider::class);
    $provider->shouldReceive('chat')->once()->withArgs(fn (array $messages, array $options) => $options === ['voice' => 'calm'])->andReturn(new LlmResponse(content: 'Hello.'));

    $result = (new AgentLoopRunner($provider, [new BasicCalculatorTool]))->run($assistant, [['role' => 'user', 'content' => 'Hi']], $conversation, options: ['voice' => 'calm']);

    expect($result->content)->toBe('Hello.');
});

test('the reasoning before a tool call is sent back on the request after the tool result', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant();
    AiModel::query()->update(['thinking_key' => 'reasoning_content']);

    $toolStep = toolCallResponse('call_1', 'get_current_datetime', []);
    $toolStep['choices'][0]['message']['reasoning_content'] = 'Draft: tell them the date warmly.';

    Http::fake([
        'fake-llm.test/*' => Http::sequence()->push($toolStep)->push(finalAnswerResponse('Today is a great day.')),
    ]);

    $this->actingAs($user)->postJson(
        route('conversations.sendMessage', ['assistant' => $assistant->id, 'id' => $conversation->id]),
        ['message' => ['content' => 'What is today\'s date?']],
    )->assertSuccessful();

    $secondRequest = Http::recorded()[1][0];
    $toolCallTurn = collect($secondRequest['messages'])->first(fn (array $message) => ! empty($message['tool_calls']));

    expect($toolCallTurn['reasoning_content'])->toBe('Draft: tell them the date warmly.');
});

test('text written alongside a tool call is kept in the final reply', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant();

    $toolStep = toolCallResponse('call_1', 'get_current_datetime', []);
    $toolStep['choices'][0]['message']['content'] = '*glances at the clock*';

    Http::fake([
        'fake-llm.test/*' => Http::sequence()->push($toolStep)->push(finalAnswerResponse('Today is a great day.')),
    ]);

    $response = $this->actingAs($user)->postJson(
        route('conversations.sendMessage', ['assistant' => $assistant->id, 'id' => $conversation->id]),
        ['message' => ['content' => 'What is today\'s date?']],
    );

    $response->assertSuccessful();
    expect($response->json('content'))->toBe("*glances at the clock*\n\nToday is a great day.");
});
