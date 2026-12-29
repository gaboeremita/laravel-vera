<?php

namespace App\Http\Controllers\Api\Conversations;

use App\Actions\Subagents\ResumeSubagent;
use App\Enums\SubagentStatus;
use App\Http\Controllers\Controller;
use App\Http\Resources\Chat\SubagentResource;
use App\Models\Assistants\AssistantUser;
use App\Models\Conversations\Conversation;
use App\Models\Conversations\Subagent;
use Illuminate\Http\JsonResponse;

class SubagentController extends Controller
{
    public function index(AssistantUser $assistantUser, Conversation $conversation, string $run): JsonResponse
    {
        return response()->json(SubagentResource::collection($conversation->subagents()->inRun($run)->with('aiModel')->get()));
    }

    /**
     * Stops it before its next tool call, or before it starts.
     */
    public function stop(AssistantUser $assistantUser, Conversation $conversation, Subagent $subagent): JsonResponse
    {
        $subagent->moveTo(SubagentStatus::Stopped);

        return $this->current($subagent);
    }

    /**
     * Lets a paused one go on, with more steps or time.
     */
    public function resume(AssistantUser $assistantUser, Conversation $conversation, Subagent $subagent, ResumeSubagent $resumeSubagent): JsonResponse
    {
        $resumeSubagent->handle($subagent);

        return $this->current($subagent);
    }

    /**
     * Ends a paused one with what it has found.
     */
    public function finish(AssistantUser $assistantUser, Conversation $conversation, Subagent $subagent): JsonResponse
    {
        $subagent->moveTo(SubagentStatus::Done, from: SubagentStatus::Paused);

        return $this->current($subagent);
    }

    private function current(Subagent $subagent): JsonResponse
    {
        return response()->json(new SubagentResource($subagent->refresh()->load('aiModel')));
    }
}
