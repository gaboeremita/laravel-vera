<?php

namespace App\Services\Mcp;

use App\DTOs\McpCapabilities;
use App\Exceptions\McpServerFailed;
use App\Models\Mcp\AssistantMcpServer;
use App\Models\Mcp\McpServer;
use Laravel\Mcp\Client\Primitives\Tool;

/**
 * The tools and skills MCP servers list, as the forms show them.
 */
class McpServerListing
{
    public function __construct(private readonly McpClientFactory $clients) {}

    /**
     * What the server lists for VERA's own token. A server that manages its
     * assistants may list its tools only for them.
     *
     * @return array{tools: list<array{name: string, label: string, description: string}>, skills: list<array{name: string, label: string, description: string}>}
     *
     * @throws McpServerFailed
     */
    public function ofServer(McpServer $server): array
    {
        return $this->list($server, $server->token);
    }

    /**
     * What the server lists for the connected assistant.
     *
     * @return array{tools: list<array{name: string, label: string, description: string}>, skills: list<array{name: string, label: string, description: string}>}
     *
     * @throws McpServerFailed
     */
    public function ofConnection(AssistantMcpServer $connection): array
    {
        return $this->list($connection->mcpServer, $connection->accessToken());
    }

    /**
     * @return array{tools: list<array{name: string, label: string, description: string}>, skills: list<array{name: string, label: string, description: string}>}
     */
    private function list(McpServer $server, ?string $token): array
    {
        return $this->clients->ask($server, $token, function (McpClient $client): array {
            $capabilities = new McpCapabilities($client->capabilities());

            return [
                'tools' => $capabilities->offersTools() ? $client->tools()->map(fn (Tool $tool): array => [
                    'name' => $tool->name,
                    'label' => $tool->title ?? $tool->name,
                    'description' => $tool->description ?? '',
                ])->values()->all() : [],
                'skills' => $capabilities->offersSkills() ? $client->skills()->map(fn (array $skill): array => [
                    'name' => $skill['frontmatter']['name'],
                    'label' => $skill['frontmatter']['name'],
                    'description' => $skill['frontmatter']['description'],
                ])->all() : [],
            ];
        });
    }
}
