<?php

namespace App\Http\Controllers\Api\Assistants;

use App\Actions\Mcp\ConnectAssistantToMcpServer;
use App\Actions\Mcp\DisconnectAssistantFromMcpServer;
use App\Http\Controllers\Controller;
use App\Models\Assistants\AssistantUser;
use App\Services\Mcp\McpServerAdmin;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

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
     * The ids of the roles the assistant has on the server.
     */
    public function show(AssistantUser $assistantUser, int $mcpServer, McpServerAdmin $admin): JsonResponse
    {
        $connection = $assistantUser->mcpServerConnection($mcpServer);

        return response()->json(['roleIds' => $admin->assistantRoleIds($connection->mcpServer, $connection->remote_id)]);
    }

    /**
     * Connects the assistant with the given roles, or gives an assistant
     * already connected those roles instead of the ones it had.
     */
    public function update(Request $request, AssistantUser $assistantUser, int $mcpServer, ConnectAssistantToMcpServer $connect): JsonResponse
    {
        $validated = $request->validate([
            'roleIds' => ['required', 'array', 'min:1'],
            'roleIds.*' => ['required', 'string', 'distinct'],
        ]);

        $connect->handle($assistantUser->assistant, $request->user()->mcpServers()->findOrFail($mcpServer), $validated['roleIds']);

        return response()->json(['connected' => true]);
    }

    public function destroy(AssistantUser $assistantUser, int $mcpServer, DisconnectAssistantFromMcpServer $disconnect): JsonResponse
    {
        $disconnect->handle($assistantUser->mcpServerConnection($mcpServer));

        return response()->json(['connected' => false]);
    }
}
