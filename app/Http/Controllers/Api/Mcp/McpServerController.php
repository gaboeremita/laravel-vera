<?php

namespace App\Http\Controllers\Api\Mcp;

use App\Actions\Mcp\DisconnectAssistantFromMcpServer;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * The user's MCP servers.
 */
class McpServerController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        return response()->json($request->user()->mcpServers()->orderBy('id')->get());
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255', Rule::unique('mcp_servers')->where('user_id', $request->user()->id)],
            'url' => ['required', 'string', 'url', 'max:255'],
            'token' => ['nullable', 'string'],
        ]);

        return response()->json($request->user()->mcpServers()->create($validated), 201);
    }

    public function update(Request $request, int $mcpServer): JsonResponse
    {
        $mcpServer = $request->user()->mcpServers()->findOrFail($mcpServer);
        $mcpServer->update($request->validate([
            'name' => ['sometimes', 'string', 'max:255', Rule::unique('mcp_servers')->where('user_id', $request->user()->id)->ignore($mcpServer->id)],
            'url' => ['sometimes', 'string', 'url', 'max:255'],
            'token' => ['sometimes', 'string'],
        ]));

        return response()->json($mcpServer);
    }

    /**
     * Disconnects the assistants connected to the server first, so none is
     * left behind on it.
     */
    public function destroy(Request $request, int $mcpServer, DisconnectAssistantFromMcpServer $disconnect): JsonResponse
    {
        $mcpServer = $request->user()->mcpServers()->findOrFail($mcpServer);
        $mcpServer->assistantMcpServers()->with('mcpServer')->get()->each(fn ($connection) => $disconnect->handle($connection));
        $mcpServer->delete();

        return response()->json(['message' => 'MCP server deleted']);
    }
}
