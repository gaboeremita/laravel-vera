<?php

use App\Actions\Conversations\BuildConversationHistory;
use App\Models\Assistants\Assistant;
use App\Models\Assistants\Pose;
use App\Models\Conversations\Conversation;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

function historyBuilder(): BuildConversationHistory
{
    return app(BuildConversationHistory::class);
}

function seedTurns(Conversation $conversation, int $count, string $prefix = 'line'): void
{
    foreach (range(1, $count) as $number) {
        $conversation->messages()->create(['role' => $number % 2 === 1 ? 'user' : 'assistant', 'content' => "{$prefix} {$number}"]);
    }
}

it('starts the history at a fixed message and jumps forward in steps of the kept size', function (int $count, int $jump, int $start) {
    $items = range(1, $count);

    expect(historyBuilder()->window($items, $jump))->toBe(array_slice($items, $start));
})->with([
    'empty' => [0, 50, 0],
    '49 messages' => [49, 50, 0],
    '99 messages' => [99, 50, 0],
    '100 messages' => [100, 50, 50],
    '149 messages' => [149, 50, 50],
    '150 messages' => [150, 50, 100],
    '230 messages' => [230, 50, 150],
    'resident 59 messages' => [59, 30, 0],
    'resident 60 messages' => [60, 30, 30],
    'resident 95 messages' => [95, 30, 60],
]);

it('keeps the same first message on consecutive turns until the history jumps', function () {
    [, $assistant, $conversation] = setUpAgentAssistant('assistant');
    seedTurns($conversation, 120);

    $before = historyBuilder()->handle($conversation, $assistant);
    seedTurns($conversation, 2, 'later');
    $after = historyBuilder()->handle($conversation, $assistant);

    expect($before)->toHaveCount(70)
        ->and($after)->toHaveCount(72)
        ->and($after[0])->toBe($before[0])
        ->and($before[0]['content'])->toBe('line 51');
});

it('shows the assistant where their earlier replies placed a chart', function () {
    [, $assistant, $conversation] = setUpAgentAssistant('assistant');
    $conversation->messages()->create(['role' => 'assistant', 'content' => "[emotion: default]\nSales fell.\n\n[chart:abc123]"]);

    expect(historyBuilder()->handle($conversation, $assistant))->toBe([['role' => 'assistant', 'content' => "Sales fell.\n\n[chart:abc123]"]]);
});

it('sends the assistant\'s earlier replies without their expression tags and the user\'s words as typed', function () {
    [, $assistant, $conversation] = setUpAgentAssistant('assistant', ['portrait_type' => 'avatar3d']);
    Pose::factory()->create(['assistant_id' => $assistant->id, 'name' => 'wave']);
    $conversation->messages()->create(['role' => 'user', 'content' => 'Hi [there]']);
    $conversation->messages()->create(['role' => 'assistant', 'content' => '[pose: wave] Hello!']);
    $current = $conversation->messages()->create(['role' => 'user', 'content' => 'And now?']);

    expect(historyBuilder()->handle($conversation, $assistant, $current->id))->toBe([
        ['role' => 'user', 'content' => 'Hi [there]'],
        ['role' => 'assistant', 'content' => 'Hello!'],
    ]);
});

it('merges the other assistants of a Discord channel into the history once each, without the triggering message', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant('assistant');
    $conversation->update(['discord_channel_id' => 'chan-1']);
    $other = Assistant::factory()->create(['name' => 'Yinlin']);
    $sibling = Conversation::factory()->create([
        'owner_type' => $user->getMorphClass(), 'owner_id' => $user->id,
        'counterpart_type' => $other->getMorphClass(), 'counterpart_id' => $other->id,
        'discord_channel_id' => 'chan-1',
    ]);

    $conversation->messages()->create(['role' => 'user', 'content' => 'gabe: hello all', 'discord_message_id' => 'd1']);
    $sibling->messages()->create(['role' => 'user', 'content' => 'gabe: hello all', 'discord_message_id' => 'd1']);
    $sibling->messages()->create(['role' => 'assistant', 'content' => 'Hi everyone.', 'discord_message_id' => 'd2']);
    $trigger = $conversation->messages()->create(['role' => 'user', 'content' => 'gabe: and you?', 'discord_message_id' => 'd3']);
    $sibling->messages()->create(['role' => 'user', 'content' => 'gabe: and you?', 'discord_message_id' => 'd3']);

    expect(historyBuilder()->forDiscordChannel($conversation->fresh(), $assistant, $user, $trigger))->toBe([
        ['role' => 'user', 'content' => 'gabe: hello all'],
        ['role' => 'user', 'content' => 'Yinlin: Hi everyone.'],
    ]);
});

it('gives a conversation between residents its own 60 and 30 history limit', function () {
    [, , $conversation] = setUpAgentAssistant('assistant');
    seedTurns($conversation, 70);

    $messages = historyBuilder()->residentMessages($conversation);

    expect($messages)->toHaveCount(40)
        ->and($messages[0]->content)->toBe('line 31');
});

it('places each tool call and its result before the reply they led to, from the first kept message on', function () {
    [, $assistant, $conversation] = setUpAgentAssistant();
    $callTool = fn (string $id, ?array $result, ?string $error) => $conversation->messages()->create([
        'role' => 'tool_call',
        'tool_calls' => [['id' => $id, 'name' => 'run_query', 'arguments' => ['sql' => 'select 1'], 'result' => $result, 'error' => $error]],
    ]);
    $asked = fn (string $id) => ['role' => 'assistant', 'content' => null, 'tool_calls' => [['id' => $id, 'name' => 'run_query', 'arguments' => ['sql' => 'select 1']]]];

    $callTool('dropped', ['rows' => 0], null);
    seedTurns($conversation, 99);
    $callTool('worked', ['rows' => 1], null);
    $callTool('failed', null, 'No such table');
    $conversation->messages()->create(['role' => 'assistant', 'content' => 'line 100']);

    $history = historyBuilder()->withToolCalls($conversation, $assistant);

    expect($history)->toHaveCount(54)
        ->and($history[0]['content'])->toBe('line 51')
        ->and(array_slice($history, -5))->toBe([
            $asked('worked'),
            ['role' => 'tool', 'tool_call_id' => 'worked', 'content' => '{"rows":1}'],
            $asked('failed'),
            ['role' => 'tool', 'tool_call_id' => 'failed', 'content' => '{"error":"No such table"}'],
            ['role' => 'assistant', 'content' => 'line 100'],
        ]);
});

it('leaves out old results that can be read again once the history takes half of the context', function () {
    [, $assistant, $conversation] = setUpAgentAssistant();
    $callTool = fn (string $name, array $result) => $conversation->messages()->create([
        'role' => 'tool_call',
        'tool_calls' => [['id' => $name, 'name' => $name, 'arguments' => [], 'result' => $result, 'error' => null]],
    ]);
    $conversation->messages()->create(['role' => 'user', 'content' => 'How were sales?']);
    $callTool('run_query', ['resultId' => 'old', 'result' => str_repeat('a', 1000)]);
    $callTool('open_skill', ['text' => str_repeat('b', 1000)]);
    $callTool('ask_user', ['answers' => str_repeat('c', 1000)]);
    $callTool('run_query', ['resultId' => 'small', 'result' => '12']);
    $callTool('run_query', ['resultId' => 'new', 'result' => str_repeat('d', 1000)]);
    $results = fn (?int $contextSize) => collect(historyBuilder()->withToolCalls($conversation, $assistant, contextSize: $contextSize))->where('role', 'tool')->pluck('content')->values();
    $whole = $results(null);

    expect($results(1_000_000)->all())->toBe($whole->all())
        ->and($shortened = $results(2_500))->toHaveCount(5)
        ->and($shortened[0])->toContain('"resultId":"old"', 'open_result')->not->toContain('aaa')
        ->and($shortened[1])->toContain('call this tool again')->not->toContain('bbb')
        ->and($shortened->slice(2)->values()->all())->toBe($whole->slice(2)->values()->all());
});
