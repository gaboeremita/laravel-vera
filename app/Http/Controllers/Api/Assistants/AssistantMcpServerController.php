<?php

namespace App\Http\Controllers\Api\Assistants;

use App\Actions\Mcp\ConnectAssistantToMcpServer;
use App\Actions\Mcp\DisconnectAssistantFromMcpServer;
use App\Http\Controllers\Controller;
use App\Models\Assistants\AssistantUser;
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

    public function update(Request $request, AssistantUser $assistantUser, int $mcpServer, ConnectAssistantToMcpServer $connect): JsonResponse
    {
        $connect->handle($assistantUser->assistant, $request->user()->mcpServers()->findOrFail($mcpServer));

        return response()->json(['connected' => true]);
    }

    public function destroy(Request $request, AssistantUser $assistantUser, int $mcpServer, DisconnectAssistantFromMcpServer $disconnect): JsonResponse
    {
        $connection = $request->user()->mcpServers()->findOrFail($mcpServer)
            ->assistantMcpServers()->where('assistant_id', $assistantUser->assistant_id)->firstOrFail();
        $disconnect->handle($connection);

        return response()->json(['connected' => false]);
    }
}
