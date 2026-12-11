<?php

namespace App\Contracts;

use App\DTOs\ChatTurnReply;
use App\DTOs\IncomingChatMessage;
use App\Exceptions\ChatTurnRejected;
use App\Exceptions\ProviderFailed;

/**
 * A slash command a chat message can start with.
 */
interface ChatCommand
{
    /**
     * The command as the user types it, such as "/create-image".
     */
    public function name(): string;

    /**
     * @param  string  $argument  what the user wrote after the command
     *
     * @throws ChatTurnRejected
     * @throws ProviderFailed
     */
    public function handle(IncomingChatMessage $message, string $argument): ChatTurnReply;
}
