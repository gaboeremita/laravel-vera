<?php

namespace App\Contracts;

use App\DTOs\ChatTurnContext;
use App\Exceptions\ChatTurnRejected;

/**
 * Gives a chat turn the tools of one concern. A provider is made fresh for
 * each turn, so it can keep the tools it gave to report what they did.
 */
interface ToolProvider
{
    /**
     * @return AgentTool[]
     *
     * @throws ChatTurnRejected when the turn needs tools the assistant's model can't use
     */
    public function tools(ChatTurnContext $turn): array;
}
