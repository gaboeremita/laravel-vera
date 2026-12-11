<?php

namespace App\Actions\Conversations;

use App\Jobs\SummarizeConversation;
use App\Models\Conversations\Conversation;

class QueueConversationSummary
{
    /**
     * Queues a summary of the messages up to the given one, unless one is already on its way.
     *
     * @param  string  $mode  "since_last" to add to the memory, "full" to write it again
     * @return bool whether it was queued
     */
    public function handle(Conversation $conversation, int $upToMessageId, string $mode = 'since_last'): bool
    {
        $lockedAt = now()->toDateTimeString();

        $locked = $conversation->newQuery()
            ->whereKey($conversation->id)
            ->whereNull('memory_summarizing_at')
            ->update(['memory_summarizing_at' => $lockedAt]);

        if ($locked !== 1) {
            return false;
        }

        SummarizeConversation::dispatch($conversation, $upToMessageId, $lockedAt, $mode);

        return true;
    }
}
