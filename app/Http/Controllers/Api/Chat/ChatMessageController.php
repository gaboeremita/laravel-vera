<?php

namespace App\Http\Controllers\Api\Chat;

use App\Actions\World\Creator\ApplyCreatorMode;
use App\Actions\World\Sessions\ResolveWorldTurnContext;
use App\DTOs\ChatTurnReply;
use App\DTOs\IncomingChatMessage;
use App\Enums\ReplyDelivery;
use App\Http\Controllers\Controller;
use App\Http\Requests\Chat\SendChatMessageRequest;
use App\Http\Resources\Chat\ChatReplyResource;
use App\Services\Chat\Channels\WebChat;
use App\Services\Chat\ChatMessageHandler;
use App\Traits\ResolvesAssistantUser;

class ChatMessageController extends Controller
{
    use ResolvesAssistantUser;

    public function store(
        SendChatMessageRequest $request,
        int $assistant,
        int $id,
        ApplyCreatorMode $applyCreatorMode,
        ResolveWorldTurnContext $resolveWorldTurnContext,
        ChatMessageHandler $chatMessageHandler,
        WebChat $channel,
    ): ChatReplyResource {
        $assistantUser = $this->resolveAssistantUser($request, $assistant);
        $conversation = $assistantUser->conversations()->findOrFail($id);
        $validated = $request->validated();
        $content = $validated['message']['content'] ?? '';
        $images = $validated['message']['images'] ?? [];

        $world = isset($validated['worldId']) ? $request->user()->worlds()->findOrFail($validated['worldId']) : null;
        $creatorMode = $world !== null ? $applyCreatorMode->handle($world, $conversation, $content) : null;
        $creatorModeDetails = ['creatorMode' => $creatorMode?->toPayload() ?? ['active' => false, 'notice' => null]];

        if ($creatorMode?->onlyActivation && empty($images[0])) {
            return new ChatReplyResource(new ChatTurnReply($conversation, null, userContent: '', details: $creatorModeDetails));
        }

        $reply = $chatMessageHandler->handle(new IncomingChatMessage(
            channel: $channel,
            assistantUser: $assistantUser,
            conversation: $conversation,
            content: $creatorMode?->content ?? $content,
            images: $images,
            delivery: $request->boolean('voice_mode') ? ReplyDelivery::LiveVoice : ReplyDelivery::Text,
            world: $world !== null ? $resolveWorldTurnContext->handle($request->user(), $world, $assistantUser->assistant, $validated, $creatorMode->creatorTurn) : null,
        ));

        return new ChatReplyResource($reply->withDetails($creatorModeDetails));
    }
}
