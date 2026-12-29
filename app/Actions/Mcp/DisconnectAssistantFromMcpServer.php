<?php

namespace App\Actions\Mcp;

use App\Exceptions\McpServerFailed;
use App\Models\Mcp\AssistantMcpServer;
use App\Services\Mcp\McpServerAdmin;

class DisconnectAssistantFromMcpServer
{
    public function __construct(private readonly McpServerAdmin $admin) {}

    /**
     * Revokes the assistant on a server that manages its assistants, then
     * forgets the connection.
     */
    public function handle(AssistantMcpServer $connection): void
    {
        if ($connection->remote_id !== null) {
            $this->admin->revokeAssistant($connection->mcpServer, $connection->remote_id);
        }

        $connection->delete();
    }

    /**
     * Forgets the connection to a server the user leaves for another one, also
     * when it no longer answers and the assistant can't be revoked there.
     */
    public function leavingServer(AssistantMcpServer $connection): void
    {
        try {
            $this->handle($connection);
        } catch (McpServerFailed $exception) {
            report($exception);
            $connection->delete();
        }
    }
}
