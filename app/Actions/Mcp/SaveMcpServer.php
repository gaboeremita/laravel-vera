<?php

namespace App\Actions\Mcp;

use App\Exceptions\McpServerFailed;
use App\Models\Mcp\McpServer;
use App\Services\Mcp\McpServerCapabilities;

class SaveMcpServer
{
    public function __construct(private readonly McpServerCapabilities $capabilities) {}

    /**
     * Saves the server with the details given and what it offers, asked from
     * it with those details. Nothing is saved when it can't be reached.
     *
     * @param  array{name?: string, url?: string, token?: ?string}  $details
     *
     * @throws McpServerFailed
     */
    public function handle(McpServer $server, array $details): McpServer
    {
        $server->fill($details);
        $server->capabilities = $this->capabilities->read($server)->declared;
        $server->save();

        return $server;
    }
}
