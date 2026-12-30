<?php

use App\Contracts\AgentTool;
use App\Models\Ai\AiModel;
use App\Models\Settings;
use App\Services\AgentLoop\AgentLoopRunner;
use App\Services\AgentLoop\ToolExecutor;
use App\Services\LlmProviders\LlmManager;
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
        route('conversations.sendMessage', ['assistant' => $assistant->id, 'conversation' => $conversation->id]),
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
        route('conversations.sendMessage', ['assistant' => $assistant->id, 'conversation' => $conversation->id]),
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
        route('conversations.sendMessage', ['assistant' => $assistant->id, 'conversation' => $conversation->id]),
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
        route('conversations.sendMessage', ['assistant' => $assistant->id, 'conversation' => $conversation->id]),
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
        route('conversations.sendMessage', ['assistant' => $assistant->id, 'conversation' => $conversation->id]),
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
        route('conversations.sendMessage', ['assistant' => $assistant->id, 'conversation' => $conversation->id]),
        ['message' => ['content' => 'What is today\'s date?']],
    )->assertSuccessful();

    $messages = collect($this->actingAs($user)->getJson(
        route('conversations.show', ['assistant' => $assistant->id, 'conversation' => $conversation->id]),
    )->assertSuccessful()->json('messages'));
    $reply = $messages->firstWhere('role', 'assistant');

    expect($conversation->messages()->where('role', 'tool_call')->exists())->toBeTrue();
    expect($messages->pluck('role')->unique()->sort()->values()->all())->toBe(['assistant', 'user']);
    expect($reply['tool_calls'])->toHaveCount(1);
    expect($reply['tool_calls'][0]['name'])->toBe('get_current_datetime');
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
        route('conversations.sendMessage', ['assistant' => $assistant->id, 'conversation' => $conversation->id]),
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
        route('conversations.sendMessage', ['assistant' => $assistant->id, 'conversation' => $conversation->id]),
        ['message' => ['content' => 'What is today\'s date?']],
    );

    $response->assertSuccessful();
    expect($response->json('content'))->toBe("*glances at the clock*\n\nToday is a great day.");
});

test('a reply written with a tool call whose result the model does not need ends the turn', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant();

    $toolStep = toolCallResponse('call_1', 'get_current_datetime', ['needsResult' => false]);
    $toolStep['choices'][0]['message']['content'] = 'Good to see you.';

    Http::fake(['fake-llm.test/*' => Http::sequence()->push($toolStep)->push(finalAnswerResponse('It is good to see you.'))]);

    $response = $this->actingAs($user)->postJson(
        route('conversations.sendMessage', ['assistant' => $assistant->id, 'conversation' => $conversation->id]),
        ['message' => ['content' => 'Hello']],
    );

    $response->assertSuccessful();
    expect($response->json('content'))->toBe('Good to see you.')
        ->and($response->json('tool_calls.0.arguments'))->toBe([])
        ->and($conversation->messages()->where('role', 'tool_call')->sole()->tool_calls[0]['arguments'])->toBe([]);
    Http::assertSentCount(1);
});

test('the model goes on after a tool call that leaves its reply open', function (string $tool, array $arguments, ?string $text, string $reply) {
    [$user, $assistant, $conversation] = setUpAgentAssistant();

    $toolStep = toolCallResponse('call_1', $tool, $arguments);
    $toolStep['choices'][0]['message']['content'] = $text;

    Http::fake(['fake-llm.test/*' => Http::sequence()->push($toolStep)->push(finalAnswerResponse('It is 234.'))]);

    $response = $this->actingAs($user)->postJson(
        route('conversations.sendMessage', ['assistant' => $assistant->id, 'conversation' => $conversation->id]),
        ['message' => ['content' => 'What is 78 times 3?']],
    );

    $response->assertSuccessful();
    expect($response->json('content'))->toBe($reply);
    Http::assertSentCount(2);
})->with([
    'a result the model needs' => ['basic_calculator', ['expression' => '78 * 3', 'needsResult' => true], 'One moment.', "One moment.\n\nIt is 234."],
    'no text' => ['basic_calculator', ['expression' => '78 * 3', 'needsResult' => false], null, 'It is 234.'],
    'a call that failed' => ['basic_calculator', ['expression' => 'seventy', 'needsResult' => false], 'One moment.', "One moment.\n\nIt is 234."],
]);

test('the model goes on when a tool returns an error whose result it did not need', function () {
    [, $assistant, $conversation] = setUpAgentAssistant();
    $refusingTool = new class implements AgentTool
    {
        public function name(): string
        {
            return 'save_note';
        }

        public function description(): string
        {
            return 'Saves a note.';
        }

        public function parameters(): array
        {
            return ['type' => 'object', 'properties' => new stdClass];
        }

        public function handle(array $arguments): array
        {
            return ['error' => 'Permission denied.'];
        }

        public function timeoutSeconds(): int
        {
            return 5;
        }

        public function retryAttempts(): int
        {
            return 1;
        }
    };
    $toolStep = toolCallResponse('call_1', 'save_note', ['needsResult' => false]);
    $toolStep['choices'][0]['message']['content'] = 'Saved.';
    Http::fake(['fake-llm.test/*' => Http::sequence()->push($toolStep)->push(finalAnswerResponse('It was refused.'))]);

    $result = (new AgentLoopRunner(app(LlmManager::class)->forModel(AiModel::sole()), [$refusingTool]))
        ->run($assistant, [['role' => 'user', 'content' => 'Save this.']], $conversation);

    expect($result->content)->toBe("Saved.\n\nIt was refused.");
});

test('two dependent tool calls are resolved in one exchange', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant();

    Http::fake([
        'fake-llm.test/*' => Http::sequence()
            ->push(toolCallResponse('call_1', 'get_current_datetime', []))
            ->push(toolCallResponse('call_2', 'basic_calculator', ['expression' => '26 * 3']))
            ->push(finalAnswerResponse('Today\'s day of the month, tripled, is 78.')),
    ]);

    $response = $this->actingAs($user)->postJson(
        route('conversations.sendMessage', ['assistant' => $assistant->id, 'conversation' => $conversation->id]),
        ['message' => ['content' => "What's today's day of the month, tripled?"]],
    );

    $response->assertSuccessful();
    expect($response->json('content'))->toBe('Today\'s day of the month, tripled, is 78.');

    $toolCallMessages = $conversation->messages()->where('role', 'tool_call')->orderBy('id')->get();
    expect($toolCallMessages)->toHaveCount(2);
    expect($toolCallMessages[0]->tool_calls[0]['name'])->toBe('get_current_datetime');
    expect($toolCallMessages[1]->tool_calls[0]['name'])->toBe('basic_calculator');

    Http::assertSentCount(3);
});

test('more than two dependent tool calls are chained until a final answer', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant();

    Http::fake([
        'fake-llm.test/*' => Http::sequence()
            ->push(toolCallResponse('call_1', 'get_current_datetime', []))
            ->push(toolCallResponse('call_2', 'basic_calculator', ['expression' => '26 * 3']))
            ->push(toolCallResponse('call_3', 'basic_calculator', ['expression' => '78 + 1']))
            ->push(finalAnswerResponse('The final result is 79.')),
    ]);

    $response = $this->actingAs($user)->postJson(
        route('conversations.sendMessage', ['assistant' => $assistant->id, 'conversation' => $conversation->id]),
        ['message' => ['content' => 'Chain a few calculations for me.']],
    );

    $response->assertSuccessful();
    expect($response->json('content'))->toBe('The final result is 79.');
    expect($conversation->messages()->where('role', 'tool_call')->count())->toBe(3);
});

test('a task exceeding the step limit stops and says it is incomplete', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant();
    $assistant->update(['agent_config' => ['step_limit' => 2]]);

    Http::fake([
        'fake-llm.test/*' => Http::sequence()
            ->push(toolCallResponse('call_1', 'get_current_datetime', []))
            ->push(toolCallResponse('call_2', 'get_current_datetime', []))
            ->push(finalAnswerResponse('I made some progress but could not finish in time.')),
    ]);

    $response = $this->actingAs($user)->postJson(
        route('conversations.sendMessage', ['assistant' => $assistant->id, 'conversation' => $conversation->id]),
        ['message' => ['content' => 'Do something that takes a while.']],
    );

    $response->assertSuccessful();
    $notice = '*Stopped after using all 2 steps. This answer is incomplete. Send a message to continue.*';
    expect($response->json('limit_reached'))->toBe('steps')
        ->and($response->json('content'))->toBe("I made some progress but could not finish in time.\n\n{$notice}")
        ->and($conversation->messages()->where('role', 'assistant')->latest('id')->value('content'))->toContain($notice)
        ->and(json_decode(toolResultSentBack(), true))->toHaveKey('stepsLeft', 1);

    expect($conversation->messages()->where('role', 'tool_call')->count())->toBe(2);
    Http::assertSentCount(3);
});

test('every tool call has a result when the steps run out halfway through several', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant();
    config(['agent.step_limit' => 1]);
    $twoCalls = toolCallResponse('call_1', 'get_current_datetime', []);
    $twoCalls['choices'][0]['message']['tool_calls'][] = [...$twoCalls['choices'][0]['message']['tool_calls'][0], 'id' => 'call_2'];
    fakeTurn($twoCalls, finalAnswerResponse('I ran out of steps.'));

    $this->actingAs($user)->postJson(
        route('conversations.sendMessage', ['assistant' => $assistant->id, 'conversation' => $conversation->id]),
        ['message' => ['content' => 'Do something.']],
    )->assertSuccessful();

    $results = collect(Http::recorded()[1][0]['messages'])->where('role', 'tool');
    expect($results->pluck('tool_call_id')->all())->toBe(['call_1', 'call_2'])
        ->and($results->last()['content'])->toContain('did not run')
        ->and($conversation->messages()->where('role', 'tool_call')->count())->toBe(1);
});

test('only a call that keeps failing with the same arguments ends the work, with an answer', function (array $secondCall, ?string $limit) {
    [$user, $assistant, $conversation] = setUpAgentAssistant();
    config(['agent.tool_retry_attempts' => 2]);
    fakeTurn(toolCallResponse('call_1', 'missing_tool', ['column' => 'sales']), toolCallResponse('call_2', 'missing_tool', $secondCall), finalAnswerResponse('Here is the report.'));

    $response = $this->actingAs($user)->postJson(
        route('conversations.sendMessage', ['assistant' => $assistant->id, 'conversation' => $conversation->id]),
        ['message' => ['content' => 'Write the report.']],
    )->assertSuccessful();

    expect($response->json('limit_reached'))->toBe($limit)
        ->and($response->json('content'))->toStartWith('Here is the report.');
})->with(['a corrected call' => [['column' => 'sales_gbp'], null], 'the same call' => [['column' => 'sales'], 'attempts']]);

test('the step limit does not trigger an error response', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant();
    $assistant->update(['agent_config' => ['step_limit' => 1]]);

    Http::fake([
        'fake-llm.test/*' => Http::sequence()
            ->push(toolCallResponse('call_1', 'get_current_datetime', []))
            ->push(finalAnswerResponse('Ran out of steps, here is what I found.')),
    ]);

    $response = $this->actingAs($user)->postJson(
        route('conversations.sendMessage', ['assistant' => $assistant->id, 'conversation' => $conversation->id]),
        ['message' => ['content' => 'Do something.']],
    );

    $response->assertSuccessful();
    $response->assertJsonMissing(['message']);
});

test('a tool call that exceeds agent.tool_timeout is interrupted, not left to run to completion', function () {
    config(['agent.tool_timeout' => 1, 'agent.tool_retry_attempts' => 2]);

    [, $assistant, $conversation] = setUpAgentAssistant();

    Http::fake([
        'fake-llm.test/*' => Http::sequence()
            ->push(toolCallResponse('call_1', 'slow_tool', []))
            ->push(finalAnswerResponse('Gave up on the slow tool.')),
    ]);

    $slowTool = new class implements AgentTool
    {
        public function name(): string
        {
            return 'slow_tool';
        }

        public function description(): string
        {
            return 'A tool that deliberately sleeps past the configured timeout.';
        }

        public function parameters(): array
        {
            return ['type' => 'object', 'properties' => new stdClass];
        }

        public function handle(array $arguments): array
        {
            sleep(5);

            return ['result' => 'should never get here'];
        }

        public function timeoutSeconds(): int
        {
            return config('agent.tool_timeout');
        }

        public function retryAttempts(): int
        {
            return config('agent.tool_retry_attempts');
        }
    };

    $runner = new AgentLoopRunner(
        (new LlmManager)->forModel(
            AiModel::with('provider')->first()
        ),
        [$slowTool],
    );

    pcntl_alarm(100);
    $start = microtime(true);
    $result = $runner->run(
        assistant: $assistant,
        messages: [['role' => 'user', 'content' => 'Use the slow tool.']],
        recorder: $conversation,
    );
    $elapsed = microtime(true) - $start;

    // The time the queue gave the job keeps running down through the calls.
    expect(pcntl_alarm(0))->toBeBetween(90, 99);

    // Two attempts of 1 s each, where letting both sleeps finish would take 10 s.
    expect($elapsed)->toBeLessThan(4.0);

    // Both attempts count as one failed step, so the model still gets another turn.
    expect($result->content)->toBe('Gave up on the slow tool.');

    $failedCall = $conversation->messages()->where('role', 'tool_call')->latest('id')->first();
    expect($failedCall->tool_calls[0]['error'])->toContain('timed out after 1 seconds');
});

it('keeps the time limit of the job when a tool may take longer', function () {
    pcntl_async_signals(true);
    pcntl_signal(SIGALRM, fn () => throw new RuntimeException('The job ran out of time.'));
    $tool = Mockery::mock(AgentTool::class, ['timeoutSeconds' => 60, 'retryAttempts' => 1]);
    $tool->expects('handle')->andReturnUsing(function (): array {
        sleep(5);

        return [];
    });

    pcntl_alarm(1);
    try {
        expect(fn () => (new ToolExecutor)->execute($tool, []))->toThrow(RuntimeException::class, 'The job ran out of time.');
    } finally {
        pcntl_alarm(0);
        pcntl_signal(SIGALRM, SIG_DFL);
    }
});

test('every request in the loop tells the model how to treat an already-returned tool result', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant();

    Http::fake([
        'fake-llm.test/*' => Http::sequence()
            ->push(toolCallResponse('call_1', 'basic_calculator', ['expression' => '1 + 1']))
            ->push(finalAnswerResponse('1 + 1 is 2.')),
    ]);

    $this->actingAs($user)->postJson(
        route('conversations.sendMessage', ['assistant' => $assistant->id, 'conversation' => $conversation->id]),
        ['message' => ['content' => 'what is 1 + 1?']],
    )->assertSuccessful();

    Http::assertSentCount(2);

    Http::assertSent(function ($request) {
        $systemMessage = collect($request['messages'])->firstWhere('role', 'system');

        return $systemMessage
            && str_contains($systemMessage['content'], 'never describe a tool call as text or JSON')
            && str_contains($systemMessage['content'], 'treat that tool as already done');
    });
});

test('the tool-usage instruction is appended to the existing system prompt, not sent as a separate message', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant();

    Http::fake([
        'fake-llm.test/*' => Http::response(finalAnswerResponse('Just a normal reply.')),
    ]);

    $this->actingAs($user)->postJson(
        route('conversations.sendMessage', ['assistant' => $assistant->id, 'conversation' => $conversation->id]),
        ['message' => ['content' => 'hello']],
    )->assertSuccessful();

    Http::assertSent(function ($request) {
        $systemMessages = collect($request['messages'])->where('role', 'system');

        return $systemMessages->count() === 1;
    });
});

test('with cache marks on, the tool-usage instruction sits inside the cached unchanging part', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant();
    $aiModel = AiModel::find(Settings::where('user_id', $user->id)->first()->data['ai_model_id']);
    $aiModel->update(['cache_marks' => true]);

    Http::fake([
        'fake-llm.test/*' => Http::response(finalAnswerResponse('Just a normal reply.')),
    ]);

    $this->actingAs($user)->postJson(
        route('conversations.sendMessage', ['assistant' => $assistant->id, 'conversation' => $conversation->id]),
        ['message' => ['content' => 'hello']],
    )->assertSuccessful();

    Http::assertSent(function ($request) {
        $firstBlock = collect($request['messages'])->firstWhere('role', 'system')['content'][0];

        return str_contains($firstBlock['text'], 'never describe a tool call as text or JSON')
            && $firstBlock['cache_control'] === ['type' => 'ephemeral'];
    });
});
