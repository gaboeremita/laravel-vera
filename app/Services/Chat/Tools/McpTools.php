<?php

namespace App\Services\Chat\Tools;

use App\Contracts\ToolProvider;
use App\DTOs\ChatTurnContext;
use App\Enums\AssistantMode;
use App\Services\AgentLoop\Tools\McpTool;
use App\Services\Mcp\McpConnections;

/**
 * Gives an agent the tools of the MCP servers it is connected to.
 */
class McpTools implements ToolProvider
{
    public function __construct(private readonly McpConnections $connections) {}

    public function tools(ChatTurnContext $turn): array
    {
        if ($turn->assistant->mode !== AssistantMode::Agent || ! $turn->supportsTools()) {
            return [];
        }

        $tools = [];
        foreach ($this->connections->forAssistant($turn->assistant) as ['server' => $server, 'client' => $client]) {
            foreach ($client->tools() as $tool) {
                $tools[] = new McpTool($client, $server->mcpServer->name, $tool);
            }
        }

        return $tools;
    }
}
