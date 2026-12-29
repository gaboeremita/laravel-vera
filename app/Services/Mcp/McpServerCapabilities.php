<?php

namespace App\Services\Mcp;

use App\DTOs\McpCapabilities;
use App\Exceptions\McpServerFailed;
use App\Models\Mcp\McpServer;
use Laravel\Mcp\Client;

/**
 * What MCP servers offer, as they declare it to VERA's client token.
 */
class McpServerCapabilities
{
    public function __construct(private readonly McpClientFactory $clients) {}

    /**
     * What the server offers, asked from it now.
     *
     * @throws McpServerFailed
     */
    public function read(McpServer $server): McpCapabilities
    {
        return $this->clients->ask($server, $server->token, fn (Client $client) => new McpCapabilities($client->capabilities()));
    }

    /**
     * What the server offered when it was last asked. A server that wasn't
     * asked yet is asked now, and a saved one keeps the answer.
     *
     * @throws McpServerFailed
     */
    public function of(McpServer $server): McpCapabilities
    {
        if ($server->capabilities === null) {
            $server->capabilities = $this->read($server)->declared;

            if ($server->exists) {
                $server->save();
            }
        }

        return $server->declared();
    }
}
