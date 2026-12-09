<?php

namespace App\DTOs;

use App\Models\Conversations\Conversation;

/**
 * The assistant's answer to a chat message, for the channel to send on.
 */
class ChatTurnReply
{
    /**
     * @param  ?string  $content  null when there is nothing to show, such as a message that only switched creator mode
     * @param  ?array{emotion: ?string, intimate: bool, pose: ?string}  $expression  the expression read from the reply, when its content has no tags left
     * @param  ?array<int, array<string, mixed>>  $toolCalls
     * @param  ?array<int, array<string, mixed>>  $usage
     * @param  ?array<string, mixed>  $action
     * @param  ?array<string, mixed>  $video
     * @param  array<string, mixed>  $details  what the turn changed for the client, such as the player's inventory
     */
    public function __construct(
        public readonly Conversation $conversation,
        public readonly ?string $content,
        public readonly ?string $userContent = null,
        public readonly ?string $thinking = null,
        public readonly ?array $expression = null,
        public readonly ?string $ttsInstructions = null,
        public readonly ?array $toolCalls = null,
        public readonly ?array $usage = null,
        public readonly ?string $systemPrompt = null,
        public readonly ?array $action = null,
        public readonly ?SynthesizedSpeech $speech = null,
        public readonly ?string $speechError = null,
        public readonly ?string $imageUrl = null,
        public readonly ?array $video = null,
        public readonly array $details = [],
    ) {}

    /**
     * @param  array<string, mixed>  $details
     */
    public function withDetails(array $details): self
    {
        return new self($this->conversation, $this->content, $this->userContent, $this->thinking, $this->expression, $this->ttsInstructions, $this->toolCalls, $this->usage, $this->systemPrompt, $this->action, $this->speech, $this->speechError, $this->imageUrl, $this->video, [...$this->details, ...$details]);
    }
}
