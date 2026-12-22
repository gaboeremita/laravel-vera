<?php

namespace App\Events;

use App\Models\Conversations\Subagent;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Contracts\Broadcasting\ShouldRescue;
use Illuminate\Foundation\Events\Dispatchable;

/**
 * Asks the user, on any page, whether a subagent that reached a limit goes on.
 */
class SubagentPaused implements ShouldBroadcastNow, ShouldRescue
{
    use Dispatchable;

    public function __construct(public readonly Subagent $subagent) {}

    /**
     * @return array<PrivateChannel>
     */
    public function broadcastOn(): array
    {
        return [new PrivateChannel("user.{$this->subagent->message->conversation->assistantUser()->user_id}")];
    }

    public function broadcastAs(): string
    {
        return 'subagent.paused';
    }

    /**
     * @return array{conversationId: int, assistantId: int, title: string, limitReached: string}
     */
    public function broadcastWith(): array
    {
        $conversation = $this->subagent->message->conversation;

        return [
            'conversationId' => $conversation->id,
            'assistantId' => $conversation->assistantUser()->assistant_id,
            'title' => $this->subagent->title,
            'limitReached' => $this->subagent->limit_reached->value,
        ];
    }
}
