<?php

namespace App\Http\Resources\Chat;

use App\Models\Conversations\Subagent;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin Subagent
 */
class SubagentResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'title' => $this->title,
            'task' => $this->task,
            'modelName' => $this->aiModel?->name,
            'status' => $this->status,
            'stepCount' => count($this->tool_calls),
            'toolCalls' => $this->tool_calls,
            'findings' => $this->findings,
            'usage' => $this->usage,
            'error' => $this->error,
            'limitReached' => $this->limit_reached,
            'extraSteps' => config('agent.extra_steps'),
            'extraMinutes' => (int) round(config('agent.subagent_timeout') / 60),
        ];
    }
}
