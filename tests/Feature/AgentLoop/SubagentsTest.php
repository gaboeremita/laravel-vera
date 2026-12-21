<?php

use App\Enums\MessageSource;
use App\Enums\SubagentKind;
use App\Enums\SubagentStatus;
use App\Events\ConversationContinued;
use App\Jobs\ContinueAfterSubagents;
use App\Jobs\RunSubagent;
use App\Models\Ai\AiModel;
use App\Models\Assistants\Assistant;
use App\Models\Conversations\Conversation;
use App\Models\Conversations\Subagent;
use App\Models\Mcp\McpServer;
use App\Models\Settings;
use App\Models\User;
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

function finishedSubagent(Conversation $conversation, array $attributes = []): Subagent
{
    $question = $conversation->messages()->create(['role' => 'user', 'content' => 'Why did profit fall?']);

    return Subagent::factory()->for($question)->create(['status' => SubagentStatus::Done, 'findings' => 'Costs rose by 12%.', ...$attributes]);
}

function continueAfter(Subagent $subagent): void
{
    app()->call([new ContinueAfterSubagents($subagent->run), 'handle']);
}

it('queues a subagent per task on the model that fits it and ends the turn', function () {
    Bus::fake();
    [$user, $assistant, $conversation] = setUpAgentAssistant();
    $ownModel = AiModel::sole();
    $easyModel = AiModel::create([...$ownModel->only(['provider_id', 'config', 'supports_tools']), 'name' => 'Small', 'endpoint' => 'small']);
    $settings = Settings::sole();
    $settings->update(['data' => [...$settings->data, 'easy_tasks_model_id' => $easyModel->id]]);
    fakeTurn(toolCallResponse('call_1', 'start_subagents', ['message' => 'I am looking into it.', 'tasks' => [
        subagentTask(['easy' => true]),
        subagentTask(['title' => 'Causes', 'easy' => false]),
    ]]));

    ask($this, $user, $assistant, $conversation)->assertSuccessful()->assertJsonPath('content', 'I am looking into it.');

    expect(Subagent::orderBy('id')->pluck('ai_model_id')->all())->toBe([$easyModel->id, $ownModel->id]);
    Bus::assertBatched(fn ($batch) => $batch->jobs->count() === 2 && $batch->connection() === 'subagents' && $batch->allowsFailures());
});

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

it('gives a subagent only the tools that read', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant();
    $server = McpServer::factory()->for($user)->create(['name' => 'Office', 'url' => 'https://fake-mcp.test/mcp', 'capabilities' => ['tools' => []]]);
    $server->assistantMcpServers()->create(['assistant_id' => $assistant->id])->tools()->createMany([['name' => 'read_page'], ['name' => 'send_page']]);
    fakeMcpServer($server->url, ['tools' => []], ['read_page', 'send_page'], readOnlyToolNames: ['read_page']);
    fakeTurn(toolCallResponse('call_1', 'basic_calculator', ['expression' => '2 + 2']), finalAnswerResponse('It is 4.'));
    $subagent = finishedSubagent($conversation, ['status' => SubagentStatus::Waiting, 'findings' => null, 'ai_model_id' => AiModel::sole()->id]);

    app()->call([new RunSubagent($subagent), 'handle']);

    $tools = collect(Http::recorded())->first(fn ($record) => str_contains($record[0]->url(), 'fake-llm.test'))[0]['tools'];
    expect(array_column(array_column($tools, 'function'), 'name'))->toBe(['get_current_datetime', 'basic_calculator', 'run_program', 'office__read_page'])
        ->and($subagent->fresh())->status->toBe(SubagentStatus::Done)->findings->toBe('It is 4.')->tool_calls->toHaveCount(1)
        ->and($conversation->messages()->count())->toBe(1);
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

it('answers from the findings, which the user does not see', function () {
    Event::fake([ConversationContinued::class]);
    [$user, $assistant, $conversation] = setUpAgentAssistant();
    $subagent = finishedSubagent($conversation);
    fakeTurn(finalAnswerResponse('Profit fell because costs rose.'));

    continueAfter($subagent);

    expect(promptOfRequest())->toContain('Costs rose by 12%.')
        ->and(offeredToolNames())->toContain('request_review')->not->toContain('start_subagents')
        ->and($conversation->messages()->where('source', MessageSource::Subagents)->count())->toBe(1);
    $messages = $this->actingAs($user)->getJson(route('conversations.show', ['assistant' => $assistant->id, 'conversation' => $conversation->id]))->json('messages');
    expect(array_column($messages, 'content'))->toBe(['Why did profit fall?', 'Profit fell because costs rose.']);
    Event::assertDispatchedTimes(ConversationContinued::class, 2);
});

it('keeps why a subagent failed', function (MaxAttemptsExceededException $exception, string $error) {
    [, , $conversation] = setUpAgentAssistant();
    $subagent = finishedSubagent($conversation, ['status' => SubagentStatus::Working, 'findings' => null]);

    (new RunSubagent($subagent))->failed($exception);

    expect($subagent->fresh())->status->toBe(SubagentStatus::Failed)->error->toBe($error);
})->with([
    'out of time' => [new TimeoutExceededException, 'It ran out of time after 900 seconds.'],
    'its process was killed' => [new MaxAttemptsExceededException, 'It was interrupted before it finished.'],
]);

it('starts nothing more after the review', function () {
    [, , $conversation] = setUpAgentAssistant();
    fakeTurn(finalAnswerResponse('Checked: costs rose.'));

    continueAfter(finishedSubagent($conversation, ['kind' => SubagentKind::Reviewer]));

    expect(offeredToolNames())->not->toContain('request_review')->not->toContain('start_subagents');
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
    $this->postJson(route('conversations.subagents.stop', [...$strangerParameters, 'subagent' => $subagent->id]))->assertNotFound();
    expect($subagent->fresh()->status)->toBe(SubagentStatus::Working);
});
