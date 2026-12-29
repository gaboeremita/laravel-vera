<?php

use App\DTOs\IncomingChatMessage;
use App\DTOs\MarkedMessage;
use App\Enums\LiveText;
use App\Events\ReplyStreamed;
use App\Models\Ai\AiModel;
use App\Models\Assistants\AssistantUser;
use App\Models\Conversations\Conversation;
use App\Services\AgentLoop\Tools\DeliverReportTool;
use App\Services\Chat\Channels\DiscordChat;
use App\Services\Chat\Channels\TelegramChat;
use App\Services\Chat\ChatMessageHandler;
use App\Services\Chat\LiveReply;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Exceptions;
use Illuminate\Support\Facades\Http;

uses(LazilyRefreshDatabase::class);

/**
 * @return list<string> the pieces that were sent, in order, with their kind
 */
function sentPieces(): array
{
    return Event::dispatched(ReplyStreamed::class)->map(fn (array $arguments): string => "{$arguments[0]->kind->value}: {$arguments[0]->text}")->all();
}

function hearSlowly(LiveReply $live, string ...$parts): void
{
    $live->answerStarts();
    foreach ($parts as $part) {
        test()->travel(1)->seconds();
        $live->hearReply($part);
    }
    $live->answerEnds();
}

it('groups what arrives together and numbers the pieces', function () {
    $live = new LiveReply(Conversation::factory()->create(), LiveText::cases());
    Event::fake([ReplyStreamed::class]);
    $this->freezeTime();

    $live->answerStarts();
    $live->hearThinking('Let me ');
    $live->hearThinking('see. ');
    $live->hearReply('Yes');
    $this->travel(1)->seconds();
    $live->hearReply(', we do');
    $live->hearReply('.');
    $live->answerEnds();
    $live->answerStarts();
    $live->hearReply('Anything else');
    $live->answerEnds();

    expect(sentPieces())->toBe(['thinking: Let me ', 'thinking: see. ', 'reply: Yes, we do', 'reply: .', "reply: \n\nAnything else"])
        ->and(Event::dispatched(ReplyStreamed::class)->map(fn (array $arguments): int => $arguments[0]->position)->all())->toBe([0, 1, 2, 3, 4])
        ->and(Event::dispatched(ReplyStreamed::class)->map(fn (array $arguments): string => $arguments[0]->replyId)->unique())->toHaveCount(1);
});

it('sends a tag, a mark or a term only once it is whole', function () {
    $live = new LiveReply(Conversation::factory()->create(), LiveText::cases(), marked: new MarkedMessage('', '', ['⟦1⟧' => 'Kaffee'], []));
    Event::fake([ReplyStreamed::class]);

    hearSlowly($live, 'Sales fell.[^ab', 'c1] Drink ⟦', '1⟧ now', " [a\n", 'b');

    expect(sentPieces())->toBe(['reply: Sales fell.', 'reply: [^abc1] Drink ', 'reply: Kaffee now', "reply:  [a\n", 'reply: b']);
});

it('keeps a report back until the tool that hands it in has checked it', function (array $parts, array $sent) {
    $live = new LiveReply(Conversation::factory()->create(), LiveText::cases(), [app(DeliverReportTool::class)]);
    Event::fake([ReplyStreamed::class]);

    hearSlowly($live, ...$parts);

    expect(sentPieces())->toBe($sent);
})->with([
    'a report' => [['[emotion: calm]', "\n# ", 'Sales in May', "\n\nThey fell."], []],
    'an answer' => [['**', 'Sales', ' fell.'], ['reply: **Sales', 'reply:  fell.']],
    'an answer without words' => [['👍'], ['reply: 👍']],
]);

it('keeps every piece within what Reverb takes', function () {
    $live = new LiveReply(Conversation::factory()->create(), LiveText::cases());
    Event::fake([ReplyStreamed::class]);

    hearSlowly($live, str_repeat('😀', 2000));

    $sizes = Event::dispatched(ReplyStreamed::class)->map(fn (array $arguments): int => strlen(json_encode(['data' => json_encode($arguments[0]->broadcastWith())])));
    expect($sizes->max())->toBeLessThan(9500)
        ->and(Event::dispatched(ReplyStreamed::class)->map(fn (array $arguments): string => $arguments[0]->text)->implode(''))->toBe(str_repeat('😀', 2000));
});

it('reports a failed broadcast once and stops', function () {
    $live = new LiveReply(Conversation::factory()->create(), LiveText::cases());
    $attempts = 0;
    Exceptions::fake();
    Event::listen(ReplyStreamed::class, function () use (&$attempts) {
        $attempts++;
        throw new RuntimeException('Reverb is down');
    });

    hearSlowly($live, 'One', ' two', ' three');

    expect($attempts)->toBe(1);
    Exceptions::assertReportedCount(1);
});

it('streams to the chat what the user chose', function (array $streaming, array $sent) {
    [$user, $assistant, $conversation] = setUpAgentAssistant();
    AssistantUser::query()->sole()->saveSettings(['streaming' => $streaming]);
    AiModel::query()->update(['thinking_key' => 'reasoning']);
    $deltas = [['reasoning' => 'A greeting.'], ['content' => 'Hello.']];
    $stream = collect($deltas)->map(fn (array $delta): string => 'data: '.json_encode(['choices' => [['delta' => $delta]]])."\n\n")->implode('').'data: {"choices":[{"delta":{},"finish_reason":"stop"}]}'."\n\n";
    Http::fake(['fake-llm.test/*' => Http::response($stream, headers: ['Content-Type' => 'text/event-stream'])]);
    Event::fake([ReplyStreamed::class]);

    $this->actingAs($user)->postJson(route('conversations.sendMessage', [$assistant, $conversation]), ['message' => ['content' => 'Hi']])
        ->assertOk()
        ->assertJsonPath('content', 'Hello.')
        ->assertJsonPath('thinking', 'A greeting.');

    expect(sentPieces())->toBe($sent);
})->with([
    'everything' => [['thinking' => true, 'replies' => true], ['thinking: A greeting.', 'reply: Hello.']],
    'only the thinking' => [['thinking' => true, 'replies' => false], ['thinking: A greeting.']],
    'only the reply' => [['thinking' => false, 'replies' => true], ['reply: Hello.']],
]);

it('asks for whole replies outside the web chat', function (string $channel) {
    [, , $conversation] = setUpAgentAssistant('assistant');
    Http::fake(['fake-llm.test/*' => Http::response(finalAnswerResponse('Evening.'))]);

    app(ChatMessageHandler::class)->handle(new IncomingChatMessage(app($channel), AssistantUser::query()->sole(), $conversation, 'Hi'));

    Http::assertSent(fn (Request $request): bool => $request['stream'] === false);
})->with([TelegramChat::class, DiscordChat::class]);

it('asks for whole replies in a world', function () {
    $scenario = worldStateScenario();

    sendWorldMessage($this, $scenario, ['user' => ['x' => 5, 'y' => 0, 'z' => -3], 'residents' => [$scenario[4]->id => ['x' => 5, 'y' => 0, 'z' => -4]]])->assertOk();

    Http::assertSent(fn (Request $request): bool => $request['stream'] === false);
});
