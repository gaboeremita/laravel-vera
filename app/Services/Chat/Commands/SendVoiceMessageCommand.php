<?php

namespace App\Services\Chat\Commands;

use App\Contracts\ChatCommand;
use App\DTOs\ChatTurnReply;
use App\DTOs\IncomingChatMessage;
use App\Enums\ReplyDelivery;
use App\Services\Chat\ChatTurnRunner;

class SendVoiceMessageCommand implements ChatCommand
{
    public function __construct(private readonly ChatTurnRunner $chatTurnRunner) {}

    public function name(): string
    {
        return '/send-voice-message';
    }

    /**
     * Answers the message as a normal chat turn, spoken as a voice message.
     */
    public function handle(IncomingChatMessage $message, string $argument): ChatTurnReply
    {
        return $this->chatTurnRunner->run($message->withContent($argument)->withDelivery(ReplyDelivery::VoiceMessage));
    }
}
