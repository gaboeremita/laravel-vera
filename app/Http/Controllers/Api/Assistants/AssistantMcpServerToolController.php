<?php

namespace App\Http\Controllers\Api\Assistants;

use App\Actions\Assistants\SaveTools;
use App\Http\Controllers\Controller;
use App\Models\Assistants\AssistantUser;
use App\Services\Mcp\McpServerTools;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * The tools of an MCP server an assistant is connected to: the ones the server
 * lists for the assistant, and the ones the user picked.
 */
class AssistantMcpServerToolController extends Controller
{
    public function index(AssistantUser $assistantUser, int $mcpServer, McpServerTools $tools): JsonResponse
    {
        $connection = $assistantUser->mcpServerConnection($mcpServer);

        return response()->json([
            'tools' => $tools->ofConnection($connection),
            'picked' => $connection->tools()->orderBy('id')->pluck('name'),
        ]);
    }

    public function update(Request $request, AssistantUser $assistantUser, int $mcpServer, SaveTools $saveTools): JsonResponse
    {
        $validated = $request->validate([
            'tools' => ['present', 'array'],
            'tools.*' => ['required', 'string', 'max:255', 'distinct'],
        ]);
        $connection = $assistantUser->mcpServerConnection($mcpServer);

        $saveTools->handle($connection->tools(), $validated['tools']);

        return response()->json(['picked' => $connection->tools()->orderBy('id')->pluck('name')]);
    }
}
