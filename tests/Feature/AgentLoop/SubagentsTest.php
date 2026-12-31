<?php

use App\Enums\MessageSource;
use App\Enums\RunLimit;
use App\Enums\SubagentKind;
use App\Enums\SubagentStatus;
use App\Events\ConversationContinued;
use App\Events\SubagentPaused;
use App\Jobs\ContinueAfterSubagents;
use App\Jobs\RunSubagent;
use App\Models\Ai\AiModel;
use App\Models\Assistants\Assistant;
use App\Models\Conversations\Conversation;
use App\Models\Conversations\Subagent;
use App\Models\Mcp\McpServer;
use App\Models\Settings;
use App\Models\User;
use App\Services\AgentLoop\Tools\RunProgramTool;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Queue\MaxAttemptsExceededException;
use Illuminate\Queue\TimeoutExceededException;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Http;
use Illuminate\Testing\TestResponse;

uses(RefreshDatabase::class);

function ask($test, User $user, Assistant $assistant, Conversation $conversation, string $content = 'Why did profit fall?'): TestResponse
{
    return $test->actingAs($user)->postJson(route('conversations.sendMessage', ['assistant' => $assistant->id, 'conversation' => $conversation->id]), ['message' => ['content' => $content]]);
}

function subagentTask(array $task = []): array
{
    return ['title' => 'Sales', 'goal' => 'Find the sales.', 'expected_result' => 'A total.', 'data' => 'The sales tables.', 'limits' => 'Only 2026.', ...$task];
}

function findingsResponse(string $answer, string $support = ''): array
{
    return toolCallResponse('call_9', 'deliver_findings', ['answer' => $answer, 'support' => $support]);
}

function finishedSubagent(Conversation $conversation, array $attributes = []): Subagent
{
    $question = $conversation->messages()->create(['role' => 'user', 'content' => 'Why did profit fall?']);

    return Subagent::factory()->for($question)->create(['status' => SubagentStatus::Done, 'findings' => 'Costs rose by 12%.', ...$attributes]);
}

function continueAfter(Subagent $subagent): void
{
    app()->call([new ContinueAfterSubagents($subagent->run), 'handle']);
}

it('queues a subagent per task on the model for subagents, or on the model of the turn, and ends the turn', function (bool $hasOwnModel) {
    Bus::fake();
    [$user, $assistant, $conversation] = setUpAgentAssistant();
    $ownModel = AiModel::sole();
    $subagentsModel = AiModel::create([...$ownModel->only(['provider_id', 'config', 'supports_tools']), 'name' => 'Small', 'endpoint' => 'small']);
    $settings = Settings::sole();
    $settings->update(['data' => [...$settings->data, 'subagents_model_id' => $hasOwnModel ? $subagentsModel->id : null]]);
    fakeTurn(toolCallResponse('call_1', 'start_subagents', ['message' => 'I am looking into it.', 'tasks' => [
        subagentTask(),
        subagentTask(['title' => 'Causes']),
    ]]));

    ask($this, $user, $assistant, $conversation)->assertSuccessful()->assertJsonPath('content', 'I am looking into it.');

    $expectedModel = $hasOwnModel ? $subagentsModel : $ownModel;
    expect(Subagent::pluck('ai_model_id')->all())->toBe([$expectedModel->id, $expectedModel->id]);
    Bus::assertDispatchedTimes(RunSubagent::class, 2);
    Bus::assertDispatched(fn (RunSubagent $job) => $job->connection === 'subagents');
})->with(['with a model for subagents' => true, 'without one' => false]);

it('queues the review on the model for the reviewer, or on the model of the turn', function (bool $hasOwnModel) {
    Bus::fake();
    [$user, $assistant, $conversation] = setUpAgentAssistant();
    $ownModel = AiModel::sole();
    $subagentsModel = AiModel::create([...$ownModel->only(['provider_id', 'config', 'supports_tools']), 'name' => 'Small', 'endpoint' => 'small']);
    $reviewerModel = AiModel::create([...$ownModel->only(['provider_id', 'config', 'supports_tools']), 'name' => 'Careful', 'endpoint' => 'careful']);
    $settings = Settings::sole();
    $settings->update(['data' => [...$settings->data, 'subagents_model_id' => $subagentsModel->id, 'reviewer_model_id' => $hasOwnModel ? $reviewerModel->id : null]]);
    fakeTurn(toolCallResponse('call_1', 'request_review', ['message' => 'I am having it checked.', 'question' => 'Why did profit fall?', 'draft' => 'Costs rose.']));

    ask($this, $user, $assistant, $conversation)->assertSuccessful()->assertJsonPath('content', 'I am having it checked.');

    expect(Subagent::sole())->kind->toBe(SubagentKind::Reviewer)->ai_model_id->toBe($hasOwnModel ? $reviewerModel->id : $ownModel->id);
})->with(['with a model for the reviewer' => true, 'without one' => false]);

it('starts none when there are more tasks than allowed', function () {
    Bus::fake();
    config(['agent.max_subagents' => 1]);
    [$user, $assistant, $conversation] = setUpAgentAssistant();
    fakeTurn(
        toolCallResponse('call_1', 'start_subagents', ['message' => 'I am looking into it.', 'tasks' => [subagentTask(), subagentTask()]]),
        finalAnswerResponse('I will do it myself.'),
    );

    ask($this, $user, $assistant, $conversation)->assertSuccessful()->assertJsonPath('content', 'I will do it myself.');

    expect(Subagent::count())->toBe(0);
    Bus::assertNothingBatched();
});

it('gives a subagent only the tools that read, inside its programs when the assistant can run them', function (bool $canRunPrograms, array $names) {
    Bus::fake([ContinueAfterSubagents::class]);
    [$user, $assistant, $conversation] = setUpAgentAssistant();
    $server = McpServer::factory()->for($user)->create(['name' => 'Office', 'url' => 'https://fake-mcp.test/mcp', 'capabilities' => ['tools' => []]]);
    $server->assistantMcpServers()->create(['assistant_id' => $assistant->id])->tools()->createMany([['name' => 'read_page'], ['name' => 'send_page']]);
    fakeMcpServer($server->url, ['tools' => []], ['read_page', 'send_page'], readOnlyToolNames: ['read_page']);
    if (! $canRunPrograms) {
        $assistant->tools()->where('name', RunProgramTool::NAME)->delete();
    }
    fakeTurn(toolCallResponse('call_1', 'get_current_datetime', []), findingsResponse('It is Monday.'));
    $subagent = finishedSubagent($conversation, ['status' => SubagentStatus::Waiting, 'findings' => null, 'ai_model_id' => AiModel::sole()->id]);

    app()->call([new RunSubagent($subagent), 'handle']);

    $tools = collect(Http::recorded())->first(fn ($record) => str_contains($record[0]->url(), 'fake-llm.test'))[0]['tools'];
    expect(array_column(array_column($tools, 'function'), 'name'))->toBe($names)
        ->and(json_encode($tools))->toContain('office__read_page')->not->toContain('office__send_page')
        ->and($subagent->fresh())->status->toBe(SubagentStatus::Done)->findings->toBe('It is Monday.')->tool_calls->toHaveCount(2)
        ->and($conversation->messages()->count())->toBe(1);
})->with([
    'with programs' => [true, ['get_current_datetime', 'run_program', 'deliver_findings']],
    'without programs' => [false, ['get_current_datetime', 'basic_calculator', 'office__read_page', 'deliver_findings']],
]);

function pausedAtSteps(Conversation $conversation): Subagent
{
    config(['agent.step_limit' => 1, 'agent.long_task_step_limit' => 2, 'agent.extra_steps' => 2]);
    $lookup = toolCallResponse('call_1', 'get_current_datetime', []);
    fakeTurn($lookup, $lookup, finalAnswerResponse('So far it is 4.'), $lookup, findingsResponse('It is 4.'));
    $subagent = finishedSubagent($conversation, ['status' => SubagentStatus::Waiting, 'findings' => null, 'ai_model_id' => AiModel::sole()->id]);
    app()->call([new RunSubagent($subagent), 'handle']);

    return $subagent->refresh();
}

it('pauses a subagent that used the steps of a long task and lets the user answer once', function () {
    Bus::fake([ContinueAfterSubagents::class]);
    Event::fake([SubagentPaused::class]);
    [$user, $assistant, $conversation] = setUpAgentAssistant();
    $subagent = pausedAtSteps($conversation);
    $parameters = ['assistant' => $assistant->id, 'conversation' => $conversation->id, 'subagent' => $subagent->id];

    expect($subagent)->status->toBe(SubagentStatus::Paused)->tool_calls->toHaveCount(2)->findings->toBe('So far it is 4.');
    Event::assertDispatched(SubagentPaused::class);
    Bus::assertNotDispatched(ContinueAfterSubagents::class);

    $this->actingAs($user)->postJson(route('conversations.subagents.resume', $parameters))->assertJsonPath('status', 'done')->assertJsonPath('findings', 'It is 4.');
    $this->postJson(route('conversations.subagents.resume', $parameters));

    $sent = collect(Http::recorded()[3][0]['messages']);
    expect($sent->where('role', 'tool'))->toHaveCount(2)
        ->and($sent->last()['content'])->toContain('go on with the task')
        ->and($subagent->fresh())->tool_calls->toHaveCount(4)->messages->toBeNull();
    Http::assertSentCount(5);
    Bus::assertDispatchedTimes(ContinueAfterSubagents::class, 1);
});

it('takes as findings only what a subagent hands in, and sends back a message without it', function () {
    Bus::fake([ContinueAfterSubagents::class]);
    [, , $conversation] = setUpAgentAssistant();
    $subagent = finishedSubagent($conversation, ['status' => SubagentStatus::Waiting, 'findings' => null, 'ai_model_id' => AiModel::sole()->id]);
    fakeTurn(finalAnswerResponse('I should fix the table order.'), findingsResponse('Costs rose by 12%.', 'Table abc123.'));

    app()->call([new RunSubagent($subagent), 'handle']);

    expect(collect(Http::recorded()[1][0]['messages'])->last())->role->toBe('user')->content->toContain('deliver_findings')
        ->and($subagent->fresh())->status->toBe(SubagentStatus::Done)->findings->toBe("Costs rose by 12%.\n\n---\n\nTable abc123.");
});

it('pauses a subagent that keeps leaving out its findings', function () {
    config(['agent.tool_retry_attempts' => 2]);
    [, , $conversation] = setUpAgentAssistant();
    $subagent = finishedSubagent($conversation, ['status' => SubagentStatus::Waiting, 'findings' => null, 'ai_model_id' => AiModel::sole()->id]);
    fakeTurn(finalAnswerResponse('A note.'), finalAnswerResponse('Another note.'), finalAnswerResponse('So far, costs rose.'));

    app()->call([new RunSubagent($subagent), 'handle']);

    expect($subagent->fresh())->status->toBe(SubagentStatus::Paused)->limit_reached->toBe(RunLimit::Attempts)->findings->toBe('So far, costs rose.');
});

it('shows a subagent the programs shared for its question', function () {
    Bus::fake([ContinueAfterSubagents::class]);
    [, , $conversation] = setUpAgentAssistant();
    $shared = fn (string $code, array $result) => $conversation->messages()->create(['role' => 'tool_call', 'tool_calls' => [['id' => 'call_1', 'name' => RunProgramTool::NAME, 'arguments' => ['code' => $code, 'share' => true], 'result' => $result, 'error' => null]]]);
    $shared('of_an_earlier_question = 1', ['printed' => '1']);
    $subagent = finishedSubagent($conversation, ['status' => SubagentStatus::Waiting, 'findings' => null, 'ai_model_id' => AiModel::sole()->id]);
    $shared('failed = 1 / 0', ['error' => 'ZeroDivisionError']);
    $shared('sales = load()', ['printed' => 'North, South']);
    fakeTurn(findingsResponse('Sales fell.'));

    app()->call([new RunSubagent($subagent), 'handle']);

    expect(promptOfRequest())->toContain('sales = load()', 'North, South')->not->toContain('of_an_earlier_question')->not->toContain('failed = 1');
});

it('gives the assistant what a paused subagent has, marked as incomplete', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant();
    $subagent = finishedSubagent($conversation, ['status' => SubagentStatus::Paused, 'limit_reached' => RunLimit::Time]);
    fakeTurn(finalAnswerResponse('Profit fell because costs rose.'));

    $this->actingAs($user)->postJson(route('conversations.subagents.finish', ['assistant' => $assistant->id, 'conversation' => $conversation->id, 'subagent' => $subagent->id]))->assertJsonPath('status', 'done');

    expect(promptOfRequest())->toContain("Costs rose by 12%.\n\nIt stopped after using all the time it had, so these findings are incomplete.");
});

it('pauses a subagent whose time is over before its next step', function () {
    [, , $conversation] = setUpAgentAssistant();
    $subagent = finishedSubagent($conversation, ['status' => SubagentStatus::Waiting, 'findings' => null, 'ai_model_id' => AiModel::sole()->id]);
    Http::fake(['fake-llm.test/*' => function () {
        $this->travel(config('agent.subagent_timeout') + 1)->seconds();

        return Http::response(count(Http::recorded()) === 0 ? toolCallResponse('call_1', 'basic_calculator', ['expression' => '2 + 2']) : finalAnswerResponse('Nothing yet.'));
    }]);

    app()->call([new RunSubagent($subagent), 'handle']);

    expect($subagent->fresh())->status->toBe(SubagentStatus::Paused)->limit_reached->toBe(RunLimit::Time)->tool_calls->toBe([]);
});

it('continues only once every subagent of the run has finished', function () {
    Bus::fake();
    [, , $conversation] = setUpAgentAssistant();
    $first = finishedSubagent($conversation, ['status' => SubagentStatus::Working]);
    $second = Subagent::factory()->for($first->message)->create(['status' => SubagentStatus::Paused, 'run' => $first->run]);

    $first->moveTo(SubagentStatus::Done);
    Bus::assertNotDispatched(ContinueAfterSubagents::class);

    $second->moveTo(SubagentStatus::Stopped);
    Bus::assertDispatchedTimes(ContinueAfterSubagents::class, 1);
});

it('stops a subagent before its next tool call', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant();
    $subagent = finishedSubagent($conversation, ['status' => SubagentStatus::Waiting, 'findings' => null, 'ai_model_id' => AiModel::sole()->id]);
    Http::fake(['fake-llm.test/*' => function () use ($user, $assistant, $conversation, $subagent) {
        $this->actingAs($user)->postJson(route('conversations.subagents.stop', ['assistant' => $assistant->id, 'conversation' => $conversation->id, 'subagent' => $subagent->id]))->assertJsonPath('status', 'stopped');

        return Http::response(toolCallResponse('call_1', 'basic_calculator', ['expression' => '2 + 2']));
    }]);

    app()->call([new RunSubagent($subagent), 'handle']);

    Http::assertSentCount(1);
    expect($subagent->fresh())->status->toBe(SubagentStatus::Stopped)->tool_calls->toBe([]);
});

it('lets the assistant start more after the findings, up to the maximum for the message', function (int $maximum, bool $canStartMore) {
    config(['agent.max_subagents' => $maximum]);
    [, , $conversation] = setUpAgentAssistant();
    fakeTurn(finalAnswerResponse('Profit fell because costs rose.'));

    continueAfter(finishedSubagent($conversation));

    expect(in_array('start_subagents', offeredToolNames(), true))->toBe($canStartMore);
})->with(['room for one more' => [2, true], 'none left' => [1, false]]);

it('answers from the findings, which the user does not see', function () {
    Event::fake([ConversationContinued::class]);
    [$user, $assistant, $conversation] = setUpAgentAssistant();
    $subagent = finishedSubagent($conversation);
    fakeTurn(finalAnswerResponse('Profit fell because costs rose.'));

    continueAfter($subagent);

    expect(promptOfRequest())->toContain('Costs rose by 12%.')
        ->and(offeredToolNames())->toContain('request_review')
        ->and($conversation->messages()->where('source', MessageSource::Subagents)->count())->toBe(1);
    $messages = $this->actingAs($user)->getJson(route('conversations.show', ['assistant' => $assistant->id, 'conversation' => $conversation->id]))->json('messages');
    expect(array_column($messages, 'content'))->toBe(['Why did profit fall?', 'Profit fell because costs rose.']);
    Event::assertDispatchedTimes(ConversationContinued::class, 2);
});

it('keeps why a subagent failed', function (MaxAttemptsExceededException $exception, string $error) {
    Bus::fake([ContinueAfterSubagents::class]);
    [, , $conversation] = setUpAgentAssistant();
    $subagent = finishedSubagent($conversation, ['status' => SubagentStatus::Working, 'findings' => null]);

    (new RunSubagent($subagent))->failed($exception);

    expect($subagent->fresh())->status->toBe(SubagentStatus::Failed)->error->toBe($error);
})->with([
    'out of time' => [new TimeoutExceededException, 'It ran out of time after 1500 seconds.'],
    'its process was killed' => [new MaxAttemptsExceededException, 'It was interrupted before it finished.'],
]);

it('can start more after the review, which it gets once', function () {
    [, , $conversation] = setUpAgentAssistant();
    fakeTurn(finalAnswerResponse('Checked: costs rose.'));

    continueAfter(finishedSubagent($conversation, ['kind' => SubagentKind::Reviewer]));

    expect(offeredToolNames())->toContain('start_subagents')->not->toContain('request_review');
});

it('tells the assistant the columns of the tables that the findings name', function () {
    [, , $conversation] = setUpAgentAssistant();
    $call = fn (string $id, array $columns) => ['id' => 'call_1', 'name' => 'office__read_page', 'arguments' => [], 'result' => ['resultId' => $id, 'result' => json_encode(['columns' => $columns, 'rows' => []])], 'error' => null];
    fakeTurn(finalAnswerResponse('Costs rose.'));

    continueAfter(finishedSubagent($conversation, ['findings' => 'The table abc123 shows it, and so does the page def456.', 'tool_calls' => [$call('abc123', ['month', 'sales_gbp']), $call('zzz999', ['unused']), [...$call('def456', []), 'result' => ['resultId' => 'def456', 'printed' => 'Closed']]]]));

    expect(promptOfRequest())->toContain('Table abc123: 0 rows, columns month, sales_gbp')->not->toContain('zzz999', 'Table def456');
});

it('stays quiet when the user stopped every subagent', function () {
    Http::fake();
    [, , $conversation] = setUpAgentAssistant();

    continueAfter(finishedSubagent($conversation, ['status' => SubagentStatus::Stopped]));

    Http::assertNothingSent();
});

it('waits for the turn of the user, whose messages wait for the answer', function () {
    Http::fake();
    [$user, $assistant, $conversation] = setUpAgentAssistant();
    $subagent = finishedSubagent($conversation);

    $userTurn = Cache::lock("user-turn:{$conversation->id}", 10);
    $userTurn->get();
    continueAfter($subagent);
    $userTurn->release();

    Cache::lock("subagent-continuation:{$conversation->id}", 10)->get();
    ask($this, $user, $assistant, $conversation)->assertUnprocessable();
    Http::assertNothingSent();

    (new ContinueAfterSubagents($subagent->run))->failed(new TimeoutExceededException);
    expect(Cache::lock("subagent-continuation:{$conversation->id}")->isLocked())->toBeFalse();
});

it('keeps the subagents of a user from others', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant();
    $subagent = finishedSubagent($conversation, ['status' => SubagentStatus::Working]);
    [$stranger, $strangerAssistant, $strangerConversation] = setUpAgentAssistant();
    $parameters = ['assistant' => $assistant->id, 'conversation' => $conversation->id];
    $strangerParameters = ['assistant' => $strangerAssistant->id, 'conversation' => $strangerConversation->id];

    $this->actingAs($user)->getJson(route('conversations.subagents.index', [...$parameters, 'run' => $subagent->run]))->assertJsonPath('0.title', $subagent->title);
    $this->actingAs($stranger)->getJson(route('conversations.subagents.index', [...$parameters, 'run' => $subagent->run]))->assertNotFound();
    foreach (['stop', 'resume', 'finish'] as $answer) {
        $this->postJson(route("conversations.subagents.{$answer}", [...$strangerParameters, 'subagent' => $subagent->id]))->assertNotFound();
    }
    expect($subagent->fresh()->status)->toBe(SubagentStatus::Working);
});
