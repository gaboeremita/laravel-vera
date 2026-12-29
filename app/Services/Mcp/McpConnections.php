<?php

namespace App\Services\Mcp;

use App\DTOs\McpCapabilities;
use App\Models\Assistants\Assistant;
use App\Models\Mcp\AssistantMcpServer;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Log;
use Laravel\Mcp\Client;
use Laravel\Mcp\Client\Primitives\Tool;

/**
 * The open connections to the MCP servers of an assistant, each made with the
 * assistant's own token, or the server's token when the server doesn't manage
 * its assistants. Bound per request or job, so the prompt and the tools of one
 * chat turn share them.
 */
class McpConnections
{
    public function __construct(private readonly McpClientFactory $clients) {}

    /**
     * @var array<int, array{connected: list<array{server: AssistantMcpServer, client: McpClient, tools: Collection<string, Tool>, skills: Collection<int, array<string, mixed>>}>, unreachable: list<AssistantMcpServer>}>
     */
    private array $connections = [];

    /**
     * The assistant's servers that answered, with the tools and skills of each
     * that the assistant can use.
     *
     * @return list<array{server: AssistantMcpServer, client: McpClient, tools: Collection<string, Tool>, skills: Collection<int, array<string, mixed>>}>
     */
    public function forAssistant(Assistant $assistant): array
    {
        return $this->connect($assistant)['connected'];
    }

    /**
     * The assistant's servers that could not be reached this turn, or that
     * failed to list what they offer. Each is logged, and the turn goes on
     * without its tools.
     *
     * @return list<AssistantMcpServer>
     */
    public function unreachableFor(Assistant $assistant): array
    {
        return $this->connect($assistant)['unreachable'];
    }

    /**
     * @return array{connected: list<array{server: AssistantMcpServer, client: McpClient, tools: Collection<string, Tool>, skills: Collection<int, array<string, mixed>>}>, unreachable: list<AssistantMcpServer>}
     */
    private function connect(Assistant $assistant): array
    {
        if (isset($this->connections[$assistant->id])) {
            return $this->connections[$assistant->id];
        }

        $connections = ['connected' => [], 'unreachable' => []];

        $servers = AssistantMcpServer::with('mcpServer')->where('assistant_id', $assistant->id)->get();
        foreach ($servers as $server) {
            try {
                $client = $this->clients->connect($server->mcpServer->url, $server->accessToken());

                $connections['connected'][] = ['server' => $server, 'client' => $client, ...$this->pickedFrom($client, $server)];
            } catch (\Throwable $e) {
                Log::warning("MCP server {$server->mcpServer->name} could not be reached: {$e->getMessage()}", ['exception' => $e]);

                $connections['unreachable'][] = $server;
            }
        }

        return $this->connections[$assistant->id] = $connections;
    }

    /**
     * What the assistant can use of what the server lists. A server is asked
     * only for the kinds of which something is picked.
     *
     * @return array{tools: Collection<string, Tool>, skills: Collection<int, array<string, mixed>>}
     */
    private function pickedFrom(McpClient $client, AssistantMcpServer $server): array
    {
        $capabilities = new McpCapabilities($client->capabilities());
        $tools = $capabilities->offersTools() ? $server->tools()->pluck('name') : new Collection;
        $skills = $capabilities->offersSkills() ? $server->skills()->pluck('name') : new Collection;

        return [
            'tools' => $tools->isEmpty() ? $tools : $client->tools()->whereIn('name', $tools),
            'skills' => $skills->isEmpty() ? $skills : $client->skills()->whereIn('frontmatter.name', $skills),
        ];
    }
}
