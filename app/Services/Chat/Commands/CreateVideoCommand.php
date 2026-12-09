<?php

namespace App\Services\Chat\Commands;

use App\Contracts\ChatCommand;
use App\DTOs\ChatTurnReply;
use App\DTOs\IncomingChatMessage;
use App\Exceptions\ChatProviderFailed;
use App\Exceptions\ChatTurnRejected;
use App\Services\Chat\ReactToChatEvent;
use App\Services\Chat\StoreUserMessage;
use App\Services\VideoGenProviders\VideoGenerationService;
use RuntimeException;

class CreateVideoCommand implements ChatCommand
{
    public function __construct(
        private readonly StoreUserMessage $storeUserMessage,
        private readonly VideoGenerationService $videoGenerationService,
        private readonly ReactToChatEvent $reactToChatEvent,
    ) {}

    public function name(): string
    {
        return '/create-video';
    }

    /**
     * Starts the video; it arrives later through PollVideoGeneration.
     */
    public function handle(IncomingChatMessage $message, string $argument): ChatTurnReply
    {
        if ($argument === '') {
            throw new ChatTurnRejected('Describe what video to generate after /create-video.');
        }

        if (! $this->videoGenerationService->isAvailableFor($message->assistantUser)) {
            throw new ChatTurnRejected('No video generation model is configured for this assistant.');
        }

        if ($message->images !== [] && ! VideoGenerationService::hasPublicUrl()) {
            throw new ChatTurnRejected(VideoGenerationService::missingPublicUrlMessage());
        }

        $userMessage = $this->storeUserMessage->handle($message);

        try {
            $described = $this->videoGenerationService->improveDescription($message->assistantUser, $message->conversation, $argument);
        } catch (RuntimeException $e) {
            throw ChatProviderFailed::from($e);
        }

        $reaction = $this->reactToChatEvent->handle($message, $argument, "[You just started making a video. What it will show: \"{$described['description']}\"]");

        try {
            $video = $this->videoGenerationService->start($message->assistantUser, $reaction->message, $described['description'], $described, $userMessage->image);
        } catch (RuntimeException $e) {
            throw ChatProviderFailed::from($e);
        }

        return new ChatTurnReply(
            $message->conversation,
            $reaction->message->content,
            userContent: $userMessage->content,
            thinking: $described['description'],
            expression: $reaction->expression,
            video: $video->toChatPayload(),
        );
    }
}
