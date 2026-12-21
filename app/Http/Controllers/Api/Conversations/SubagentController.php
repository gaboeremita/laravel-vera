<?php

namespace App\Http\Controllers\Api\Conversations;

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

        return response()->json(new SubagentResource($subagent->refresh()->load('aiModel')));
    }
}
