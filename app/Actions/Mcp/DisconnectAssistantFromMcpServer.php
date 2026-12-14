<?php

namespace App\Actions\Mcp;

use App\Models\Mcp\AssistantMcpServer;
use App\Services\Mcp\McpServerAdmin;

class DisconnectAssistantFromMcpServer
{
    public function __construct(private readonly McpServerAdmin $admin) {}

    /**
     * Revokes the assistant on the server, then forgets its token.
     */
    public function handle(AssistantMcpServer $connection): void
    {
        $this->admin->revokeAssistant($connection->mcpServer, $connection->remote_id);
        $connection->delete();
    }
}
