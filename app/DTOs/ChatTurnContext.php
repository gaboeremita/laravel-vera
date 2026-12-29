<?php

namespace App\DTOs;

use App\Contracts\ChatChannel;
use App\Contracts\TtsProvider;
use App\DTOs\World\WorldTurnContext;
use App\Enums\LiveText;
use App\Enums\TurnMode;
use App\Models\Ai\AiModel;
use App\Models\Ai\VoiceModel;
use App\Models\Assistants\Assistant;
use App\Models\Assistants\Sentiment;
use App\Models\Conversations\Conversation;
use App\Models\Conversations\Message;
use App\Models\Media\Image;

/**
 * Everything resolved for one chat turn, shared by the prompt contributors and tool providers.
 */
class ChatTurnContext
{
    public readonly Assistant $assistant;

    /**
     * @param  ?TtsProvider  $tts  the voice provider shaping a spoken reply, when the assistant has a voice model selected
     */
    public function __construct(
        public readonly IncomingChatMessage $message,
        public readonly Message $userMessage,
        public readonly ?Image $attachedImage,
        public readonly ?AiModel $aiModel,
        public readonly TurnMode $turnMode,
        public readonly ?VoiceModel $voiceModel,
        public readonly ?TtsProvider $tts,
        public readonly ?Sentiment $sentiment,
    ) {
        $this->assistant = $message->assistantUser->assistant;
    }

    public function reportQuestion(): Message
    {
        return $this->message->continuation?->question ?? $this->userMessage;
    }

    public function channel(): ChatChannel
    {
        return $this->message->channel;
    }

    public function conversation(): Conversation
    {
        return $this->message->conversation;
    }

    public function world(): ?WorldTurnContext
    {
        return $this->message->world;
    }

    /**
     * Whether the reply shows where its statements come from. Characters in a world just know things.
     */
    public function showsSources(): bool
    {
        return $this->assistant->shows_sources && $this->channel()->showsSources() && $this->world() === null;
    }

    /**
     * What the user sees while the assistant writes it. Characters in a world just talk.
     *
     * @return list<LiveText>
     */
    public function liveTexts(): array
    {
        return $this->channel()->streamsReplies() && $this->world() === null ? $this->message->assistantUser->liveTexts() : [];
    }

    public function supportsTools(): bool
    {
        return (bool) $this->aiModel?->supports_tools;
    }
}
