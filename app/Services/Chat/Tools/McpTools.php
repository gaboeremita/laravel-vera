<?php

namespace App\Services\Chat\Tools;

use App\Contracts\ToolProvider;
use App\DTOs\ChatTurnContext;
use App\DTOs\McpCapabilities;
use App\Enums\AssistantMode;
use App\Models\Assistants\Assistant;
use App\Services\AgentLoop\Tools\McpTool;
use App\Services\Mcp\McpConnections;

/**
 * Gives an agent the tools the user picked from the MCP servers it is connected to.
 */
class McpTools implements ToolProvider
{
    public function __construct(private readonly McpConnections $connections) {}

    public function tools(ChatTurnContext $turn): array
    {
        if ($turn->assistant->mode !== AssistantMode::Agent || ! $turn->supportsTools()) {
            return [];
        }

        return $this->forAssistant($turn->assistant);
    }

    /**
     * @return list<McpTool>
     */
    public function forAssistant(Assistant $assistant): array
    {
        $tools = [];
        foreach ($this->connections->forAssistant($assistant) as ['server' => $server, 'client' => $client]) {
            if (! (new McpCapabilities($client->capabilities()))->offersTools()) {
                continue;
            }

            $picked = $server->tools()->pluck('name')->all();
            foreach ($this->connections->toolsOf($client)->whereIn('name', $picked) as $tool) {
                $tools[] = new McpTool($client, $server->mcpServer, $tool);
            }
        }

        return $tools;
    }

    /**
     * Those that change nothing, for work the user doesn't follow call by call.
     *
     * @return list<McpTool>
     */
    public function readOnlyFor(Assistant $assistant): array
    {
        return array_values(array_filter($this->forAssistant($assistant), fn (McpTool $tool): bool => $tool->isReadOnly()));
    }
}
