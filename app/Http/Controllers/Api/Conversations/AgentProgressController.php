<?php

namespace App\Http\Controllers\Api\Conversations;

use App\Http\Controllers\Controller;
use App\Models\Assistants\AssistantUser;
use App\Models\Conversations\Conversation;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Cache;

class AgentProgressController extends Controller
{
    public function show(AssistantUser $assistantUser, Conversation $conversation): JsonResponse
    {
        $status = Cache::get("agent-progress:{$conversation->id}");

        return response()->json([
            'in_progress' => $status !== null,
            'status' => $status,
        ]);
    }
}
