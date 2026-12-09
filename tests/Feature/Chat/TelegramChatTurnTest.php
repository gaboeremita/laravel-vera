<?php

use App\DTOs\ChatTurnReply;
use App\DTOs\IncomingChatMessage;
use App\Jobs\SummarizeConversation;
use App\Models\Assistants\AssistantUser;
use App\Models\Conversations\Conversation;
use App\Services\Chat\Channels\TelegramChat;
use App\Services\Chat\ChatMessageHandler;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;

uses(RefreshDatabase::class);

/**
 * @return array{0: AssistantUser, 1: Conversation}
 */
function telegramAssistant(): array
{
    [$user, $assistant, $conversation] = setUpAgentAssistant('assistant', ['prompt' => [
        'identity' => ['You are a night-shift radio host.'],
        'secret trigger' => ['The word lighthouse wakes your hidden side.'],
        'creator mode' => ['Your creator may speak to you directly.'],
        'voice mode' => ['Keep replies easy to say aloud.'],
    ]]);
    $conversation->update(['title' => 'New conversation', 'long_term_memory' => 'The user works nights at the harbour.']);

    return [AssistantUser::where('user_id', $user->id)->where('assistant_id', $assistant->id)->firstOrFail(), $conversation->fresh()];
}

function sendTelegramMessage(AssistantUser $assistantUser, Conversation $conversation, string $content): ChatTurnReply
{
    return app(ChatMessageHandler::class)->handle(new IncomingChatMessage(
        channel: app(TelegramChat::class),
        assistantUser: $assistantUser,
        conversation: $conversation,
        content: $content,
    ));
}

it('gives a Telegram reply the secret trigger, creator mode and long-term memory, and leaves out voice mode', function () {
    [$assistantUser, $conversation] = telegramAssistant();
    Http::fake(['fake-llm.test/*' => Http::response(finalAnswerResponse('Evening.'))]);

    sendTelegramMessage($assistantUser, $conversation, 'Are you on air?');

    expect(promptOfRequest(0))
        ->toContain('The word lighthouse wakes your hidden side.')
        ->toContain('Your creator may speak to you directly.')
        ->not->toContain('Keep replies easy to say aloud.')
        ->and(collect(Http::recorded()[0][0]['messages'])->pluck('content')->implode("\n"))->toContain('The user works nights at the harbour.');
});

it('stores a Telegram reply without its expression tags and names the conversation after the first message', function () {
    [$assistantUser, $conversation] = telegramAssistant();
    Http::fake(['fake-llm.test/*' => Http::response(finalAnswerResponse('[emotion: happy] Evening.'))]);

    $reply = sendTelegramMessage($assistantUser, $conversation, 'Are you on air?');

    expect($reply->content)->toBe('Evening.')
        ->and($conversation->fresh()->title)->toBe('Are you on air?')
        ->and($conversation->messages()->where('role', 'assistant')->value('content'))->toBe('Evening.');
});

it('queues a summary of a Telegram conversation once enough messages build up', function () {
    Queue::fake();
    [$assistantUser, $conversation] = telegramAssistant();
    $conversation->update(['auto_summarize_enabled' => true]);
    $conversation->messages()->createMany(array_fill(0, 48, ['role' => 'user', 'content' => 'Still there?']));
    Http::fake(['fake-llm.test/*' => Http::response(finalAnswerResponse('Evening.'))]);

    sendTelegramMessage($assistantUser, $conversation, 'Are you on air?');

    Queue::assertPushed(SummarizeConversation::class);
});
