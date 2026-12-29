<?php

namespace App\Http\Controllers\Api\Mcp;

use App\Http\Controllers\Controller;
use App\Http\Requests\Mcp\McpServerAddressRequest;
use App\Services\Mcp\McpServerAdmin;
use Illuminate\Http\JsonResponse;

/**
 * What a role of an MCP server allows.
 */
class McpServerRolePermissionController extends Controller
{
    public function index(McpServerAddressRequest $request, string $role, McpServerAdmin $admin): JsonResponse
    {
        $validated = $request->validate(['group' => ['nullable', 'string']]);

        return response()->json($admin->rolePermissions($request->mcpServer(), $role, $validated['group'] ?? null));
    }
}
