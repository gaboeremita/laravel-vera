<?php

namespace App\Services\Chat\Tools;

use App\Contracts\ToolProvider;
use App\DTOs\ChatTurnContext;
use App\Enums\AssistantMode;
use App\Services\AgentLoop\Tools\RunProgramTool;
use App\Services\Programs\ProgramRunner;

/**
 * Lets an agent calculate with programs, which reach only those of their MCP tools that read.
 */
class ProgramTools implements ToolProvider
{
    public function __construct(
        private readonly ProgramRunner $programRunner,
        private readonly McpTools $mcpTools,
    ) {}

    public function tools(ChatTurnContext $turn): array
    {
        if ($turn->assistant->mode !== AssistantMode::Agent || ! $turn->supportsTools() || $turn->world() !== null) {
            return [];
        }

        return [new RunProgramTool($this->programRunner, $turn->conversation(), $this->mcpTools->readOnlyFor($turn->assistant))];
    }
}
