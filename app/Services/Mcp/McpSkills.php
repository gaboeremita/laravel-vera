<?php

namespace App\Services\Mcp;

use App\DTOs\McpCapabilities;
use App\Models\Assistants\Assistant;

/**
 * The skills the user picked for an assistant from its MCP servers.
 */
class McpSkills
{
    public function __construct(private readonly McpConnections $connections) {}

    /**
     * @return list<McpSkill>
     */
    public function forAssistant(Assistant $assistant): array
    {
        $skills = [];
        foreach ($this->connections->forAssistant($assistant) as ['server' => $server, 'client' => $client]) {
            if (! (new McpCapabilities($client->capabilities()))->offersSkills()) {
                continue;
            }

            $picked = $server->skills()->pluck('name')->all();
            foreach ($this->connections->skillsOf($client)->whereIn('frontmatter.name', $picked) as $listed) {
                $skills[] = new McpSkill($client, $server->mcpServer->name, $listed);
            }
        }

        return $skills;
    }
}
