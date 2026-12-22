<?php

namespace App\Actions\Mcp;

use App\Actions\Assistants\SavePickedNames;
use App\Exceptions\McpServerFailed;
use App\Models\Assistants\Assistant;
use App\Models\Mcp\AssistantMcpServer;
use App\Models\Mcp\McpServer;
use App\Services\Mcp\McpServerAdmin;
use App\Services\Mcp\McpServerCapabilities;
use App\Services\Mcp\McpServerListing;
use Illuminate\Support\Facades\DB;

class ConnectAssistantToMcpServer
{
    public function __construct(
        private readonly McpServerAdmin $admin,
        private readonly McpServerCapabilities $capabilities,
        private readonly McpServerListing $listing,
        private readonly SavePickedNames $savePickedNames,
    ) {}

    /**
     * Connects the assistant to a server that doesn't manage its assistants,
     * which it then uses with the server's own token. On a server that does,
     * gives an assistant already connected the roles in place of the ones it
     * had; otherwise creates the assistant there with the roles and keeps the
     * id and token it returns. When the roles can't be given or what the
     * server lists can't be read, the assistant is revoked on the server again
     * and nothing is kept. A new connection starts with every tool and skill
     * the server lists for the assistant.
     *
     * @param  list<string>  $roleIds
     */
    public function handle(Assistant $assistant, McpServer $server, array $roleIds): AssistantMcpServer
    {
        $existing = $server->assistantMcpServers()->where('assistant_id', $assistant->id)->first();

        if (! $this->capabilities->of($server)->offersAdministration()) {
            return $existing ?? $this->keep($server, ['assistant_id' => $assistant->id]);
        }

        if ($existing !== null) {
            $this->admin->replaceAssistantRoles($server, $existing->remote_id, $roleIds);

            return $existing;
        }

        $created = $this->admin->createAssistant($server, $assistant->name);

        try {
            $this->admin->replaceAssistantRoles($server, $created['id'], $roleIds);

            return $this->keep($server, [
                'assistant_id' => $assistant->id,
                'remote_id' => $created['id'],
                'token' => $created['token'],
            ]);
        } catch (McpServerFailed $exception) {
            rescue(fn () => $this->admin->revokeAssistant($server, $created['id']));

            throw $exception;
        }
    }

    /**
     * @param  array{assistant_id: int, remote_id?: string, token?: string}  $attributes
     *
     * @throws McpServerFailed when what the server lists can't be read
     */
    private function keep(McpServer $server, array $attributes): AssistantMcpServer
    {
        $connection = $server->assistantMcpServers()->make($attributes);
        $offers = $server->declared();
        $listed = $offers->offersTools() || $offers->offersSkills() ? $this->listing->ofConnection($connection) : ['tools' => [], 'skills' => []];

        return DB::transaction(function () use ($connection, $listed): AssistantMcpServer {
            $connection->save();
            $this->savePickedNames->handle($connection->tools(), array_column($listed['tools'], 'name'));
            $this->savePickedNames->handle($connection->skills(), array_column($listed['skills'], 'name'));

            return $connection;
        });
    }
}
