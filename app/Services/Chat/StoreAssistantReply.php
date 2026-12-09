<?php

namespace App\Services\Chat;

use App\Jobs\SummarizeConversation;
use App\Models\Conversations\Conversation;
use App\Models\Conversations\Message;

class StoreAssistantReply
{
    private const MEMORY_SUMMARY_TRIGGER_COUNT = 50;

    /**
     * Stores the reply and queues a long-term memory summary once enough
     * messages have built up since the last one.
     *
     * @param  array<string, mixed>  $attributes
     */
    public function handle(Conversation $conversation, array $attributes): Message
    {
        $message = $conversation->messages()->create(['role' => 'assistant', ...$attributes]);

        $this->queueSummary($conversation, $message->id);

        return $message;
    }

    private function queueSummary(Conversation $conversation, int $replyId): void
    {
        $checkpoint = $conversation->memory_checkpoint_message_id ?? 0;
        $pendingCount = $conversation->messages()->where('id', '>', $checkpoint)->count();

        if (! $conversation->auto_summarize_enabled || $pendingCount < self::MEMORY_SUMMARY_TRIGGER_COUNT) {
            return;
        }

        $lockedAt = now()->toDateTimeString();

        $locked = $conversation->newQuery()
            ->whereKey($conversation->id)
            ->whereNull('memory_summarizing_at')
            ->update(['memory_summarizing_at' => $lockedAt]);

        if ($locked === 1) {
            SummarizeConversation::dispatch($conversation, $replyId, $lockedAt);
        }
    }
}
