<?php

namespace App\Services\Chat\Tools;

use App\Contracts\ToolProvider;
use App\DTOs\ChatTurnContext;
use App\Services\AgentLoop\Tools\AdjustSentimentsTool;

class SentimentTools implements ToolProvider
{
    public function tools(ChatTurnContext $turn): array
    {
        return $turn->sentiment !== null && $turn->supportsTools()
            ? [new AdjustSentimentsTool($turn->sentiment, $turn->turnMode)]
            : [];
    }
}
