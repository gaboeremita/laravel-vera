<?php

namespace App\Services\Chat\Commands;

use App\Contracts\ChatCommand;
use App\DTOs\ChatTurnReply;
use App\DTOs\IncomingChatMessage;
use App\Enums\AssistantPortraitType;
use App\Exceptions\ChatTurnRejected;
use App\Jobs\GenerateAvatarBackground;
use App\Services\Chat\ReactToChatEvent;
use App\Services\Chat\StoreUserMessage;

class ChangeBackgroundCommand implements ChatCommand
{
    public function __construct(
        private readonly StoreUserMessage $storeUserMessage,
        private readonly ReactToChatEvent $reactToChatEvent,
    ) {}

    public function name(): string
    {
        return '/change-background';
    }

    public function handle(IncomingChatMessage $message, string $argument): ChatTurnReply
    {
        if ($argument === '') {
            throw new ChatTurnRejected('Describe the background to change to after /change-background.');
        }

        if ($message->assistantUser->assistant->portrait_type !== AssistantPortraitType::Avatar3D) {
            throw new ChatTurnRejected('Background changes are only available for 3D avatar assistants.');
        }

        $userMessage = $this->storeUserMessage->handle($message);

        GenerateAvatarBackground::dispatchFor($message->assistantUser, $message->conversation, $argument);

        $reaction = $this->reactToChatEvent->handle($message, $argument, "[The scene has just moved to a new location: \"{$argument}\"]");

        return new ChatTurnReply(
            $message->conversation,
            $reaction->message->content,
            userContent: $userMessage->content,
            expression: $reaction->expression,
            usage: $reaction->message->usage,
        );
    }
}
