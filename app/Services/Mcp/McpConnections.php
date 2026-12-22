<?php

namespace App\Services\Mcp;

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
     * @var array<int, array{connected: list<array{server: AssistantMcpServer, client: McpClient}>, unreachable: list<AssistantMcpServer>}>
     */
    private array $connections = [];

    /**
     * @var array<int, Collection<string, Tool>>
     */
    private array $tools = [];

    /**
     * @var array<int, Collection<int, array<string, mixed>>>
     */
    private array $skills = [];

    /**
     * The assistant's servers that answered.
     *
     * @return list<array{server: AssistantMcpServer, client: McpClient}>
     */
    public function forAssistant(Assistant $assistant): array
    {
        return $this->connect($assistant)['connected'];
    }

    /**
     * The assistant's servers that could not be reached this turn. Each is
     * logged, and the turn goes on without its tools.
     *
     * @return list<AssistantMcpServer>
     */
    public function unreachableFor(Assistant $assistant): array
    {
        return $this->connect($assistant)['unreachable'];
    }

    /**
     * The tools a connected server lists, asked for once.
     *
     * @return Collection<string, Tool>
     */
    public function toolsOf(Client $client): Collection
    {
        return $this->tools[spl_object_id($client)] ??= $client->tools();
    }

    /**
     * The skills a connected server lists, asked for once.
     *
     * @return Collection<int, array<string, mixed>>
     */
    public function skillsOf(McpClient $client): Collection
    {
        return $this->skills[spl_object_id($client)] ??= $client->skills();
    }

    /**
     * @return array{connected: list<array{server: AssistantMcpServer, client: McpClient}>, unreachable: list<AssistantMcpServer>}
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

                $connections['connected'][] = ['server' => $server, 'client' => $client];
            } catch (\Throwable $e) {
                Log::warning("MCP server {$server->mcpServer->name} could not be reached: {$e->getMessage()}", ['exception' => $e]);

                $connections['unreachable'][] = $server;
            }
        }

        return $this->connections[$assistant->id] = $connections;
    }
}
