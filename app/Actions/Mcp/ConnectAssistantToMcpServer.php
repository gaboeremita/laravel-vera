<?php

namespace App\Actions\Mcp;

use App\Models\Assistants\Assistant;
use App\Models\Mcp\AssistantMcpServer;
use App\Models\Mcp\McpServer;
use App\Services\Mcp\McpServerAdmin;

class ConnectAssistantToMcpServer
{
    public function __construct(private readonly McpServerAdmin $admin) {}

    /**
     * Creates the assistant on the server and keeps the id and token it
     * returns. An assistant already connected stays as it is.
     */
    public function handle(Assistant $assistant, McpServer $server): AssistantMcpServer
    {
        $existing = $server->assistantMcpServers()->where('assistant_id', $assistant->id)->first();
        if ($existing !== null) {
            return $existing;
        }

        $created = $this->admin->createAssistant($server, $assistant->name);

        return $server->assistantMcpServers()->create([
            'assistant_id' => $assistant->id,
            'remote_id' => $created['id'],
            'token' => $created['token'],
        ]);
    }
}
