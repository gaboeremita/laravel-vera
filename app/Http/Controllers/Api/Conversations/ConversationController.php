<?php

namespace App\Http\Controllers\Api\Conversations;

use App\Actions\Reports\DeleteReportExports;
use App\Http\Controllers\Controller;
use App\Jobs\GenerateAvatarBackground;
use App\Models\Assistants\AssistantUser;
use App\Models\Conversations\Conversation;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ConversationController extends Controller
{
    public function index(AssistantUser $assistantUser): JsonResponse
    {
        return response()->json($assistantUser->conversations()->orderByDesc('updated_at')->get(['id', 'title', 'world_session_id', 'updated_at']));
    }

    public function store(AssistantUser $assistantUser): JsonResponse
    {
        $conversation = $assistantUser->conversations()->create(['title' => Conversation::NEW_TITLE]);
        $conversation->messages()->create(['role' => 'assistant', 'content' => $assistantUser->assistant->opening_message ?? '']);
        GenerateAvatarBackground::dispatchForOpening($assistantUser, $conversation);

        return response()->json($conversation, 201);
    }

    public function update(Request $request, AssistantUser $assistantUser, Conversation $conversation): JsonResponse
    {
        $conversation->update($request->validate(['title' => ['required', 'string', 'max:100']]));

        return response()->json($conversation);
    }

    public function destroy(AssistantUser $assistantUser, Conversation $conversation, DeleteReportExports $exports): JsonResponse
    {
        $exports->duringConversationDeletion(Conversation::whereKey($conversation->id));

        return response()->json(['message' => 'Conversation deleted']);
    }
}
