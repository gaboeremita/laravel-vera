<?php

namespace App\Events;

use App\Enums\ContinuationStatus;
use App\Models\Conversations\Conversation;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Contracts\Broadcasting\ShouldRescue;
use Illuminate\Foundation\Events\Dispatchable;

/**
 * Says how far an assistant is with the answer they give on their own, after
 * their subagents.
 */
class ConversationContinued implements ShouldBroadcastNow, ShouldRescue
{
    use Dispatchable;

    /**
     * @param  ?int  $afterMessageId  the last message before the answer
     */
    public function __construct(
        public readonly Conversation $conversation,
        public readonly ContinuationStatus $status,
        public readonly ?int $afterMessageId = null,
        public readonly ?string $failureReason = null,
    ) {}

    /**
     * @return array<PrivateChannel>
     */
    public function broadcastOn(): array
    {
        return [
            new PrivateChannel("conversation.{$this->conversation->id}"),
            new PrivateChannel("user.{$this->conversation->assistantUser()->user_id}"),
        ];
    }

    public function broadcastAs(): string
    {
        return 'conversation.continued';
    }

    /**
     * @return array{conversationId: int, assistantId: int, assistantName: string, status: string, afterMessageId: ?int, failureReason: ?string}
     */
    public function broadcastWith(): array
    {
        $assistant = $this->conversation->assistantUser()->assistant;

        return [
            'conversationId' => $this->conversation->id,
            'assistantId' => $assistant->id,
            'assistantName' => $assistant->name,
            'status' => $this->status->value,
            'afterMessageId' => $this->afterMessageId,
            'failureReason' => $this->failureReason,
        ];
    }
}
