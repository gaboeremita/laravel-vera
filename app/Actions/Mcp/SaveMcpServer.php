<?php

namespace App\Actions\Mcp;

use App\Exceptions\McpServerFailed;
use App\Models\Mcp\AssistantMcpServer;
use App\Models\Mcp\McpServer;
use App\Services\Mcp\McpServerCapabilities;
use Illuminate\Database\Eloquent\Collection;

class SaveMcpServer
{
    public function __construct(
        private readonly McpServerCapabilities $capabilities,
        private readonly DisconnectAssistantFromMcpServer $disconnect,
    ) {}

    /**
     * Saves the server with the details given and what it offers, asked from
     * it with those details. Nothing is saved when it can't be reached. When
     * its URL moves to another host, the saved token stays behind and its
     * assistants are disconnected, since both belong to the first host.
     *
     * @param  array{name?: string, url?: string, token?: ?string}  $details
     *
     * @throws McpServerFailed
     */
    public function handle(McpServer $server, array $details): McpServer
    {
        $moves = $server->exists && isset($details['url']) && ! $server->sharesOriginWith($details['url']);
        $connections = $moves ? $server->assistantMcpServers()->with('mcpServer')->get() : new Collection;

        $server->fill([...($moves ? ['token' => null] : []), ...$details]);
        $server->capabilities = $this->capabilities->read($server)->declared;
        $connections->each(fn (AssistantMcpServer $connection) => $this->disconnect->leavingServer($connection));
        $server->save();

        return $server;
    }
}
