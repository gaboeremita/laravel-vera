<?php

namespace App\Http\Controllers\Api\Chat;

use App\DTOs\ChatTurnReply;
use App\DTOs\IncomingChatMessage;
use App\Http\Controllers\Controller;
use App\Http\Requests\Chat\SendChatMessageRequest;
use App\Http\Resources\Chat\ChatReplyResource;
use App\Models\Assistants\AssistantUser;
use App\Models\Conversations\Conversation;
use App\Models\Conversations\Message;
use App\Services\Chat\Channels\WebChat;
use App\Services\Chat\ChatMessageHandler;
use App\Services\Chat\ChatRequestReplies;
use App\Services\Chat\ConversationTurnLock;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ChatMessageController extends Controller
{
    private const MESSAGES_PER_PAGE = 50;

    /**
     * A page of the conversation's messages, oldest first, ending before the given one.
     */
    public function index(Request $request, AssistantUser $assistantUser, Conversation $conversation): JsonResponse
    {
        $messages = $conversation->messages()
            ->shownToUser()
            ->with(['image', 'video', 'reportPdf'])
            ->when($request->has('before'), fn ($query) => $query->where('id', '<', $request->integer('before')))
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->take(self::MESSAGES_PER_PAGE + 1)
            ->get();

        return response()->json([
            'messages' => $messages->take(self::MESSAGES_PER_PAGE)->reverse()->values()->map(fn (Message $message) => [
                ...$message->withoutRelations()->toArray(),
                'image_url' => $message->image?->url,
                'video' => $message->video?->toChatPayload(),
                ...($conversation->world_session_id === null && $message->isDeliveredReport()
                    ? ['isReport' => true, 'reportExport' => $message->reportPdf?->payload()]
                    : []),
            ]),
            'has_more' => $messages->count() > self::MESSAGES_PER_PAGE,
        ]);
    }

    public function store(SendChatMessageRequest $request, AssistantUser $assistantUser, Conversation $conversation, ChatMessageHandler $chatMessageHandler, WebChat $channel, ConversationTurnLock $turnLock, ChatRequestReplies $replies): JsonResponse
    {
        return $replies->once($conversation, $request->requestId(), fn (): JsonResponse => (new ChatReplyResource($turnLock->duringUserTurn($conversation, fn (): ChatTurnReply => $chatMessageHandler->handle(new IncomingChatMessage(
            channel: $channel,
            assistantUser: $assistantUser,
            conversation: $conversation,
            content: $request->messageContent(),
            images: $request->images(),
            delivery: $request->delivery(),
            requestId: $request->requestId(),
        )))))->response($request));
    }
}
