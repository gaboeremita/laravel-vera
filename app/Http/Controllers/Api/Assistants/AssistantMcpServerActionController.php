<?php

namespace App\Http\Controllers\Api\Assistants;

use App\Http\Controllers\Controller;
use App\Models\Assistants\AssistantUser;
use App\Services\Mcp\McpServerAdmin;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * What an assistant asked an MCP server to do, which waits there for the
 * user's approval.
 */
class AssistantMcpServerActionController extends Controller
{
    public function __construct(private readonly McpServerAdmin $admin) {}

    public function index(Request $request, AssistantUser $assistantUser, int $mcpServer): JsonResponse
    {
        $validated = $request->validate([
            'ids' => ['required', 'array'],
            'ids.*' => ['required', 'string'],
        ]);
        $connection = $assistantUser->mcpServerConnection($mcpServer);

        return response()->json($this->admin->actions($connection->mcpServer, $connection->remote_id, $validated['ids']));
    }

    public function rows(Request $request, AssistantUser $assistantUser, int $mcpServer, string $action): JsonResponse
    {
        $validated = $request->validate(['offset' => ['required', 'integer', 'min:0']]);
        $connection = $assistantUser->mcpServerConnection($mcpServer);

        return response()->json($this->admin->actionRows($connection->mcpServer, $connection->remote_id, $action, (int) $validated['offset']));
    }

    /**
     * The user approves or denies an action; the line tells the assistant how it
     * went, as the user's next message. There is no line while the action still
     * waits, because what it would change is different by now.
     */
    public function answer(Request $request, AssistantUser $assistantUser, int $mcpServer, string $action): JsonResponse
    {
        $validated = $request->validate([
            'accept' => ['required', 'boolean'],
            'version' => ['required', 'string'],
        ]);
        $connection = $assistantUser->mcpServerConnection($mcpServer);
        $decided = $this->admin->decideAction($connection->mcpServer, $connection->remote_id, $action, $validated['version'], $request->boolean('accept'));

        return response()->json([
            'action' => $decided,
            'line' => match ($decided['status']) {
                'done' => "[You approve \"{$decided['reason']}\": the change is done]",
                'denied' => "[You deny \"{$decided['reason']}\": everything stays as it was]",
                'failed' => "[You approve \"{$decided['reason']}\", but it failed and everything stays as it was: {$decided['error']}]",
                default => null,
            },
        ]);
    }
}
