<?php

namespace App\Actions\Mcp;

use App\Exceptions\McpServerFailed;
use App\Models\Assistants\Assistant;
use App\Models\Mcp\AssistantMcpServer;
use App\Models\Mcp\McpServer;
use App\Services\Mcp\McpServerAdmin;

class ConnectAssistantToMcpServer
{
    public function __construct(private readonly McpServerAdmin $admin) {}

    /**
     * Gives an assistant already connected the roles in place of the ones it
     * had. Otherwise creates the assistant on the server with the roles and
     * keeps the id and token it returns; when the roles can't be given, the
     * assistant is revoked on the server again and nothing is kept.
     *
     * @param  list<string>  $roleIds
     */
    public function handle(Assistant $assistant, McpServer $server, array $roleIds): AssistantMcpServer
    {
        $existing = $server->assistantMcpServers()->where('assistant_id', $assistant->id)->first();
        if ($existing !== null) {
            $this->admin->replaceAssistantRoles($server, $existing->remote_id, $roleIds);

            return $existing;
        }

        $created = $this->admin->createAssistant($server, $assistant->name);

        try {
            $this->admin->replaceAssistantRoles($server, $created['id'], $roleIds);
        } catch (McpServerFailed $exception) {
            rescue(fn () => $this->admin->revokeAssistant($server, $created['id']));

            throw $exception;
        }

        return $server->assistantMcpServers()->create([
            'assistant_id' => $assistant->id,
            'remote_id' => $created['id'],
            'token' => $created['token'],
        ]);
    }
}
