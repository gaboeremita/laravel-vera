<?php

namespace App\Http\Controllers\Api\Conversations;

use App\Actions\QueueConversationSummary;
use App\Http\Controllers\Controller;
use App\Models\Assistants\AssistantUser;
use App\Models\Conversations\Conversation;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ConversationMemoryController extends Controller
{
    public function show(AssistantUser $assistantUser, Conversation $conversation): JsonResponse
    {
        return response()->json([
            'long_term_memory' => $conversation->long_term_memory,
            'pending_count' => $conversation->unsummarizedMessages()->count(),
            'is_summarizing' => $conversation->memory_summarizing_at !== null,
            'auto_summarize_enabled' => $conversation->auto_summarize_enabled,
        ]);
    }

    public function update(Request $request, AssistantUser $assistantUser, Conversation $conversation): JsonResponse
    {
        $validated = $request->validate([
            'long_term_memory' => ['sometimes', 'nullable', 'string'],
            'auto_summarize_enabled' => ['sometimes', 'boolean'],
        ]);

        if ($conversation->memory_summarizing_at !== null) {
            return response()->json(['message' => 'Memory is being summarized in the background.'], 409);
        }

        $conversation->update($validated);

        return response()->json([
            'long_term_memory' => $conversation->long_term_memory,
            'auto_summarize_enabled' => $conversation->auto_summarize_enabled,
        ]);
    }

    public function summarize(Request $request, AssistantUser $assistantUser, Conversation $conversation, QueueConversationSummary $queueConversationSummary): JsonResponse
    {
        $validated = $request->validate([
            'mode' => ['sometimes', 'string', 'in:since_last,full'],
        ]);

        $mode = $validated['mode'] ?? 'since_last';

        if ($mode === 'full') {
            $conversation->update(['memory_checkpoint_message_id' => 0]);
        }

        $upToMessageId = $conversation->unsummarizedMessages()->max('id');
        if ($upToMessageId === null) {
            return response()->json(['queued' => false]);
        }

        return response()->json($queueConversationSummary->handle($conversation, $upToMessageId, $mode) ? ['queued' => true] : ['queued' => false, 'already_summarizing' => true]);
    }

    public function unlock(AssistantUser $assistantUser, Conversation $conversation): JsonResponse
    {
        $conversation->update(['memory_summarizing_at' => null]);

        return response()->json(['long_term_memory' => $conversation->long_term_memory]);
    }
}
