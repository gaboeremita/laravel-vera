<?php

namespace App\Services\Chat\Tools;

use App\Actions\Charts\BuildChart;
use App\Contracts\ToolProvider;
use App\DTOs\ChatTurnContext;
use App\DTOs\McpCapabilities;
use App\Enums\AssistantMode;
use App\Services\AgentLoop\Tools\McpTool;
use App\Services\AgentLoop\Tools\ShowChartTool;
use App\Services\Mcp\McpConnections;

/**
 * Gives an agent the tools the user picked from the MCP servers it is connected
 * to and, outside worlds, the one that draws charts from the tables they return.
 */
class McpTools implements ToolProvider
{
    public function __construct(
        private readonly McpConnections $connections,
        private readonly BuildChart $buildChart,
    ) {}

    public function tools(ChatTurnContext $turn): array
    {
        if ($turn->assistant->mode !== AssistantMode::Agent || ! $turn->supportsTools()) {
            return [];
        }

        $tools = [];
        foreach ($this->connections->forAssistant($turn->assistant) as ['server' => $server, 'client' => $client]) {
            if (! (new McpCapabilities($client->capabilities()))->offersTools()) {
                continue;
            }

            $picked = $server->tools()->pluck('name')->all();
            foreach ($client->tools()->whereIn('name', $picked) as $tool) {
                $tools[] = new McpTool($client, $server->mcpServer, $tool);
            }
        }

        if ($tools !== [] && $turn->world() === null) {
            $tools[] = new ShowChartTool($this->buildChart, $turn->conversation());
        }

        return $tools;
    }
}
