<?php

namespace App\Services\Chat\Commands;

use App\Contracts\ChatCommand;
use App\DTOs\ChatTurnReply;
use App\DTOs\IncomingChatMessage;
use App\Exceptions\ChatTurnRejected;
use App\Models\Media\Image;
use App\Services\Chat\ReactToChatEvent;
use App\Services\Chat\StoreUserMessage;
use App\Services\ImageGenProviders\ImageGenerationService;

class CreateImageCommand implements ChatCommand
{
    public function __construct(
        private readonly StoreUserMessage $storeUserMessage,
        private readonly ImageGenerationService $imageGenerationService,
        private readonly ReactToChatEvent $reactToChatEvent,
    ) {}

    public function name(): string
    {
        return '/create-image';
    }

    public function handle(IncomingChatMessage $message, string $argument): ChatTurnReply
    {
        if ($argument === '') {
            throw new ChatTurnRejected('Describe what image to generate after /create-image.');
        }

        $userMessage = $this->storeUserMessage->handle($message);
        $generated = $this->imageGenerationService->generate($message->assistantUser, $message->conversation, $argument);
        $reaction = $this->reactToChatEvent->handle($message, $argument, "[You just generated and are sending an image. What it depicts: \"{$generated['enhancedPrompt']}\"]");
        $image = Image::storeFromBase64($generated['imageData'], $reaction->message, $message->mediaPath());

        return new ChatTurnReply(
            $message->conversation,
            $reaction->message->content,
            userContent: $userMessage->content,
            thinking: $generated['enhancedPrompt'],
            expression: $reaction->expression,
            usage: $reaction->message->usage,
            imageUrl: $image->url,
        );
    }
}
