<?php

namespace App\Services\Chat;

use App\Actions\Conversations\QueueConversationSummary;
use App\Models\Conversations\Conversation;
use App\Models\Conversations\Message;

class StoreAssistantReply
{
    private const MEMORY_SUMMARY_TRIGGER_COUNT = 50;

    public function __construct(private readonly QueueConversationSummary $queueConversationSummary) {}

    /**
     * Stores the reply and queues a long-term memory summary once enough
     * messages have built up since the last one.
     *
     * @param  array<string, mixed>  $attributes
     */
    public function handle(Conversation $conversation, array $attributes): Message
    {
        $message = $conversation->messages()->create(['role' => 'assistant', ...$attributes]);

        if ($conversation->auto_summarize_enabled && $conversation->unsummarizedMessages()->count() >= self::MEMORY_SUMMARY_TRIGGER_COUNT) {
            $this->queueConversationSummary->handle($conversation, $message->id);
        }

        return $message;
    }
}
