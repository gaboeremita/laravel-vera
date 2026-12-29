<?php

namespace App\Events;

use App\Enums\LiveText;
use App\Models\Conversations\Conversation;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;

/**
 * Brings the next piece of a reply that is being written. The complete reply arrives apart.
 */
class ReplyStreamed implements ShouldBroadcastNow
{
    use Dispatchable;

    /**
     * @param  string  $replyId  what the pieces of one reply share
     * @param  int  $position  its place among them, from 0
     */
    public function __construct(
        public readonly Conversation $conversation,
        public readonly string $replyId,
        public readonly int $position,
        public readonly LiveText $kind,
        public readonly string $text,
    ) {}

    /**
     * @return array<PrivateChannel>
     */
    public function broadcastOn(): array
    {
        return [new PrivateChannel("conversation.{$this->conversation->id}")];
    }

    public function broadcastAs(): string
    {
        return 'reply.streamed';
    }

    /**
     * @return array{replyId: string, position: int, kind: string, text: string}
     */
    public function broadcastWith(): array
    {
        return [
            'replyId' => $this->replyId,
            'position' => $this->position,
            'kind' => $this->kind->value,
            'text' => $this->text,
        ];
    }
}
