<?php

use App\Models\User;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;

uses(LazilyRefreshDatabase::class);

function finishedCall(string $name, ?array $result, ?string $error = null): array
{
    return ['id' => $name, 'name' => $name, 'arguments' => [], 'result' => $result, 'error' => $error];
}

it('lists every tool called for the reply being written, with the running one last', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant();
    $conversation->recordToolCall(finishedCall('earlier_question', []));
    $conversation->messages()->create(['role' => 'assistant', 'content' => 'Done.']);
    $conversation->messages()->create(['role' => 'user', 'content' => 'And in May?']);
    foreach ([finishedCall('run_query', ['rows' => []]), finishedCall('run_query', ['error' => 'No such table']), finishedCall('show_chart', null, 'Timed out')] as $call) {
        $conversation->beginToolCall($call['name']);
        $conversation->recordToolCall($call);
    }
    $conversation->beginToolCall('run_program');
    // A program can run for minutes.
    $this->travel(5)->minutes();

    $progress = fn () => $this->actingAs($user)->getJson(route('conversations.agent-progress', [$assistant, $conversation]))->assertOk();

    $finished = [
        ['name' => 'run_query', 'error' => null, 'isRunning' => false],
        ['name' => 'run_query', 'error' => 'No such table', 'isRunning' => false],
        ['name' => 'show_chart', 'error' => 'Timed out', 'isRunning' => false],
    ];
    $progress()->assertExactJson(['toolCalls' => [...$finished, ['name' => 'run_program', 'error' => null, 'isRunning' => true]]]);

    $conversation->endAgentRun();
    $progress()->assertExactJson(['toolCalls' => $finished]);

    $conversation->messages()->create(['role' => 'assistant', 'content' => 'They fell.']);
    $progress()->assertExactJson(['toolCalls' => []]);
});

it('returns 404 for the tool calls of another user\'s conversation', function () {
    [, $assistant, $conversation] = setUpAgentAssistant();

    $this->actingAs(User::factory()->create())->getJson(route('conversations.agent-progress', [$assistant, $conversation]))->assertNotFound();
});
