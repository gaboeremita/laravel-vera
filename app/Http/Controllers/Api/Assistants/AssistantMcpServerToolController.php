<?php

namespace App\Http\Controllers\Api\Assistants;

use App\Actions\Assistants\SavePickedNames;
use App\Http\Controllers\Controller;
use App\Models\Assistants\AssistantUser;
use App\Models\Mcp\AssistantMcpServer;
use App\Services\Mcp\McpServerListing;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * The tools and skills of an MCP server an assistant is connected to: the ones
 * the server lists for the assistant, and the ones the user picked.
 */
class AssistantMcpServerToolController extends Controller
{
    public function index(AssistantUser $assistantUser, int $mcpServer, McpServerListing $listing): JsonResponse
    {
        $connection = $assistantUser->mcpServerConnection($mcpServer);

        return response()->json([...$listing->ofConnection($connection), 'picked' => $this->picked($connection)]);
    }

    public function update(Request $request, AssistantUser $assistantUser, int $mcpServer, SavePickedNames $savePickedNames): JsonResponse
    {
        $validated = $request->validate([
            'tools' => ['array'],
            'tools.*' => ['required', 'string', 'max:255', 'distinct'],
            'skills' => ['array'],
            'skills.*' => ['required', 'string', 'max:255', 'distinct'],
        ]);

        $connection = $assistantUser->mcpServerConnection($mcpServer);
        DB::transaction(function () use ($connection, $validated, $savePickedNames): void {
            if (isset($validated['tools'])) {
                $savePickedNames->handle($connection->tools(), $validated['tools']);
            }
            if (isset($validated['skills'])) {
                $savePickedNames->handle($connection->skills(), $validated['skills']);
            }
        });

        return response()->json(['picked' => $this->picked($connection)]);
    }

    /**
     * @return array{tools: Collection<int, string>, skills: Collection<int, string>}
     */
    private function picked(AssistantMcpServer $connection): array
    {
        return [
            'tools' => $connection->tools()->orderBy('id')->pluck('name'),
            'skills' => $connection->skills()->orderBy('id')->pluck('name'),
        ];
    }
}
