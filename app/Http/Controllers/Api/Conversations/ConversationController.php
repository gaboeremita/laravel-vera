<?php

namespace App\Http\Controllers\Api\Conversations;

use App\Http\Controllers\Controller;
use App\Models\World\WorldUser;
use App\Traits\ResolvesAssistantUser;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ConversationController extends Controller
{
    use ResolvesAssistantUser;

    private const MESSAGES_PER_PAGE = 50;

    public function index(Request $request, int $assistant): JsonResponse
    {

        $assistantUser = $this->resolveAssistantUser($request, $assistant);

        $conversations = $assistantUser
            ->conversations()
            ->when($request->filled('worldSessionId'), fn ($query) => $query->where('world_session_id', $request->integer('worldSessionId')))
            ->orderByDesc('updated_at')
            ->get(['id', 'title', 'world_session_id', 'updated_at']);

        return response()->json($conversations);
    }

    public function show(Request $request, int $assistant, int $id): JsonResponse
    {
        $assistantUser = $this->resolveAssistantUser($request, $assistant);

        $conversation = $assistantUser
            ->conversations()
            ->findOrFail($id);

        $limit = self::MESSAGES_PER_PAGE;

        $query = $conversation->messages()
            ->where('role', '!=', 'tool_call')
            ->with(['image', 'video'])
            ->orderByDesc('created_at');

        if ($request->has('before')) {
            $query->where('id', '<', (int) $request->input('before'));
        }

        // Fetch one extra to determine if older messages exist
        $messages = $query->take($limit + 1)->get();
        $hasMore = $messages->count() > $limit;

        // Trim to limit, reverse to chronological order
        $messages = $messages->take($limit)->reverse()->values();

        $messages->transform(function ($message) {
            $message->image_url = $message->image?->url;
            $videoPayload = $message->video?->toChatPayload();
            unset($message->image, $message->video);
            $message->setAttribute('video', $videoPayload);

            return $message;
        });

        return response()->json([
            'messages' => $messages,
            'has_more' => $hasMore,
        ]);
    }

    public function store(Request $request, int $assistant): JsonResponse
    {
        $validated = $request->validate([
            'worldId' => ['nullable', 'integer', 'required_with:worldSessionId', 'exists:worlds,id'],
            'worldSessionId' => ['nullable', 'integer', 'exists:world_sessions,id'],
        ]);

        $assistantUser = $this->resolveAssistantUser($request, $assistant);

        $world = isset($validated['worldId'])
            ? $request->user()->worlds()->findOrFail($validated['worldId'])
            : null;
        $resident = $world?->residents()->where('assistant_id', $assistant)->first();

        $worldSessionId = null;
        if (isset($validated['worldSessionId'])) {
            $worldUser = WorldUser::where('world_id', $world->id)->where('user_id', $request->user()->id)->firstOrFail();
            $worldSessionId = $worldUser->sessions()->findOrFail($validated['worldSessionId'])->id;

            $existing = $assistantUser->conversations()->where('world_session_id', $worldSessionId)->first();
            if ($existing !== null) {
                return response()->json($existing, 201);
            }
        }

        $conversation = $assistantUser
            ->conversations()
            ->create(['title' => 'New conversation', 'world_session_id' => $worldSessionId]);

        $conversation->messages()->create([
            'role' => 'assistant',
            'content' => $world !== null
                ? ($resident?->opening_message ?? '')
                : ($assistantUser->assistant->opening_message ?? ''),
        ]);

        return response()->json($conversation, 201);
    }

    public function destroy(Request $request, int $assistant, int $id): JsonResponse
    {
        $assistantUser = $this->resolveAssistantUser($request, $assistant);

        $conversation = $assistantUser
            ->conversations()
            ->findOrFail($id);

        $conversation->delete();

        return response()->json(['message' => 'Conversation deleted']);
    }

    public function update(Request $request, int $assistant, int $id): JsonResponse
    {
        $validated = $request->validate([
            'title' => ['required', 'string', 'max:100'],
        ]);

        $conversation = $this->resolveAssistantUser($request, $assistant)
            ->conversations()
            ->findOrFail($id);

        $conversation->update($validated);

        return response()->json($conversation);
    }
}
