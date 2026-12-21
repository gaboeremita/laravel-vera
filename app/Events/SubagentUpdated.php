<?php

namespace App\Events;

use App\Models\Conversations\Subagent;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Contracts\Broadcasting\ShouldRescue;
use Illuminate\Foundation\Events\Dispatchable;

/**
 * Says how far a subagent is. What it found is loaded apart, since it can be
 * larger than a broadcast allows.
 */
class SubagentUpdated implements ShouldBroadcastNow, ShouldRescue
{
    use Dispatchable;

    public function __construct(public readonly Subagent $subagent) {}

    /**
     * @return array<PrivateChannel>
     */
    public function broadcastOn(): array
    {
        return [new PrivateChannel("conversation.{$this->subagent->message->conversation_id}")];
    }

    public function broadcastAs(): string
    {
        return 'subagent.updated';
    }

    /**
     * @return array{id: int, run: string, status: string, stepCount: int}
     */
    public function broadcastWith(): array
    {
        return [
            'id' => $this->subagent->id,
            'run' => $this->subagent->run,
            'status' => $this->subagent->status->value,
            'stepCount' => count($this->subagent->tool_calls),
        ];
    }
}
