<?php

namespace App\Http\Controllers\Api\Assistants;

use App\Actions\Mcp\ConnectAssistantToMcpServer;
use App\Actions\Mcp\DisconnectAssistantFromMcpServer;
use App\Http\Controllers\Controller;
use App\Models\Assistants\AssistantUser;
use App\Services\Mcp\McpServerAdmin;
use App\Services\Mcp\McpServerCapabilities;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * The user's MCP servers an assistant is connected to.
 */
class AssistantMcpServerController extends Controller
{
    public function index(Request $request, AssistantUser $assistantUser): JsonResponse
    {
        return response()->json(
            $request->user()->mcpServers()
                ->whereHas('assistantMcpServers', fn ($query) => $query->where('assistant_id', $assistantUser->assistant_id))
                ->orderBy('id')
                ->pluck('id'),
        );
    }

    /**
     * The ids of the roles the assistant has on the server, none on a server
     * that doesn't manage its assistants.
     */
    public function show(AssistantUser $assistantUser, int $mcpServer, McpServerAdmin $admin): JsonResponse
    {
        $connection = $assistantUser->mcpServerConnection($mcpServer);

        return response()->json(['roleIds' => $connection->remote_id === null ? [] : $admin->assistantRoleIds($connection->mcpServer, $connection->remote_id)]);
    }

    /**
     * Connects the assistant, or gives an assistant already connected other
     * roles. A server that manages its assistants needs at least one role, and
     * any other takes none.
     */
    public function update(Request $request, AssistantUser $assistantUser, int $mcpServer, ConnectAssistantToMcpServer $connect, McpServerCapabilities $capabilities): JsonResponse
    {
        $server = $request->user()->mcpServers()->findOrFail($mcpServer);
        $needsRoles = $capabilities->of($server)->offersAdministration();
        $validated = $request->validate([
            'roleIds' => [Rule::requiredIf($needsRoles), 'array', $needsRoles ? 'min:1' : 'max:0'],
            'roleIds.*' => ['required', 'string', 'distinct'],
        ]);

        $connect->handle($assistantUser->assistant, $server, $validated['roleIds'] ?? []);

        return response()->json(['connected' => true]);
    }

    public function destroy(AssistantUser $assistantUser, int $mcpServer, DisconnectAssistantFromMcpServer $disconnect): JsonResponse
    {
        $disconnect->handle($assistantUser->mcpServerConnection($mcpServer));

        return response()->json(['connected' => false]);
    }
}
