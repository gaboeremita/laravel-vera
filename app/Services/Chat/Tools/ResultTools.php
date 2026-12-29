<?php

namespace App\Services\Chat\Tools;

use App\Contracts\ToolProvider;
use App\DTOs\ChatTurnContext;
use App\Enums\AssistantMode;
use App\Services\AgentLoop\Tools\OpenResultTool;

/**
 * Lets an agent open old results again, when their model has a context size
 * and the history leaves out what doesn't fit.
 */
class ResultTools implements ToolProvider
{
    public function tools(ChatTurnContext $turn): array
    {
        if ($turn->assistant->mode !== AssistantMode::Agent || ! $turn->supportsTools() || $turn->world() !== null || $turn->aiModel->context_size === null) {
            return [];
        }

        return [new OpenResultTool($turn->conversation())];
    }
}
