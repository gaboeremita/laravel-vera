<?php

namespace App\Http\Controllers\Api\World\Residents;

use App\Actions\World\Creator\ApplyCreatorMode;
use App\Actions\World\Sessions\ResolveWorldTurnContext;
use App\DTOs\ChatTurnReply;
use App\DTOs\IncomingChatMessage;
use App\Http\Controllers\Controller;
use App\Http\Requests\World\Residents\SendWorldChatMessageRequest;
use App\Http\Resources\Chat\ChatReplyResource;
use App\Models\Conversations\Conversation;
use App\Models\World\Residents\WorldResident;
use App\Models\World\Sessions\WorldSession;
use App\Models\World\World;
use App\Services\Chat\Channels\WebChat;
use App\Services\Chat\ChatMessageHandler;
use App\Services\Chat\ChatRequestReplies;
use Illuminate\Http\JsonResponse;

class WorldConversationController extends Controller
{
    /**
     * Starts the player's chat with a resident in the session, or picks up the one they have.
     */
    public function store(World $world, WorldSession $session, WorldResident $resident): JsonResponse
    {
        $conversation = Conversation::withResident($session, $resident);
        if ($conversation->messages()->doesntExist()) {
            $conversation->messages()->create(['role' => 'assistant', 'content' => $resident->opening_message ?? '']);
        }

        return response()->json($conversation, 201);
    }

    public function storeMessage(
        SendWorldChatMessageRequest $request,
        World $world,
        WorldSession $session,
        WorldResident $resident,
        ApplyCreatorMode $applyCreatorMode,
        ResolveWorldTurnContext $resolveWorldTurnContext,
        ChatMessageHandler $chatMessageHandler,
        WebChat $channel,
        ChatRequestReplies $replies,
    ): JsonResponse {
        $conversation = Conversation::withResident($session, $resident);

        return $replies->once($conversation, $request->requestId(), function () use ($request, $world, $session, $resident, $conversation, $applyCreatorMode, $resolveWorldTurnContext, $chatMessageHandler, $channel): JsonResponse {
            $images = $request->images();
            $creatorMode = $applyCreatorMode->handle($world, $conversation, $request->messageContent());

            if ($creatorMode->onlyActivation && empty($images[0])) {
                $reply = new ChatTurnReply($conversation, null, userContent: '');
            } else {
                $reply = $chatMessageHandler->handle(new IncomingChatMessage(
                    channel: $channel,
                    assistantUser: $session->assistantUserOf($resident),
                    conversation: $conversation,
                    content: $creatorMode->content,
                    images: $images,
                    delivery: $request->delivery(),
                    world: $resolveWorldTurnContext->handle($session, $resident, $request->validated(), $creatorMode->creatorTurn),
                    requestId: $request->requestId(),
                ));
            }

            return (new ChatReplyResource($reply->withDetails(['creatorMode' => $creatorMode->toPayload()])))->response($request);
        });
    }
}
