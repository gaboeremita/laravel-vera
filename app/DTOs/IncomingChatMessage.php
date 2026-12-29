<?php

namespace App\DTOs;

use App\Contracts\ChatChannel;
use App\DTOs\World\WorldTurnContext;
use App\Enums\ReplyDelivery;
use App\Models\Assistants\AssistantUser;
use App\Models\Conversations\Conversation;

/**
 * A message a channel received, before anything is stored.
 */
class IncomingChatMessage
{
    /**
     * @param  list<string>  $images  base64 images sent with the message
     * @param  ?SubagentContinuation  $continuation  set when the app sends the findings of subagents in place of a user's message
     * @param  ?ToolCallRequest  $openingCall  a tool call the turn starts with, before the assistant decides anything
     * @param  ?string  $requestId  the same for every attempt to send the message, in channels whose client tries again
     * @param  string  $authorPrefix  who wrote it, in channels several people write in, such as "alex: "
     */
    public function __construct(
        public readonly ChatChannel $channel,
        public readonly AssistantUser $assistantUser,
        public readonly Conversation $conversation,
        public readonly string $content,
        public readonly array $images = [],
        public readonly string $authorPrefix = '',
        public readonly ?string $discordMessageId = null,
        public readonly ReplyDelivery $delivery = ReplyDelivery::Text,
        public readonly ?WorldTurnContext $world = null,
        public readonly ?SubagentContinuation $continuation = null,
        public readonly ?ToolCallRequest $openingCall = null,
        public readonly ?string $requestId = null,
    ) {}

    public function withContent(string $content): self
    {
        return new self($this->channel, $this->assistantUser, $this->conversation, $content, $this->images, $this->authorPrefix, $this->discordMessageId, $this->delivery, $this->world, $this->continuation, $this->openingCall, $this->requestId);
    }

    public function withDelivery(ReplyDelivery $delivery): self
    {
        return new self($this->channel, $this->assistantUser, $this->conversation, $this->content, $this->images, $this->authorPrefix, $this->discordMessageId, $delivery, $this->world, $this->continuation, $this->openingCall, $this->requestId);
    }

    public function withOpeningCall(ToolCallRequest $openingCall): self
    {
        return new self($this->channel, $this->assistantUser, $this->conversation, $this->content, $this->images, $this->authorPrefix, $this->discordMessageId, $this->delivery, $this->world, $this->continuation, $openingCall, $this->requestId);
    }

    /**
     * The message as it's stored and sent to the model, with its author.
     */
    public function attributedContent(): string
    {
        return $this->authorPrefix.$this->content;
    }

    /**
     * Where images sent and generated in the conversation are stored.
     */
    public function mediaPath(): string
    {
        return "messages/{$this->assistantUser->user_id}/{$this->conversation->id}";
    }
}
