<?php

namespace App\Http\Controllers\Api\Mcp;

use App\Http\Controllers\Controller;
use App\Http\Requests\Mcp\McpServerAddressRequest;
use App\Services\Mcp\McpServerAdmin;
use Illuminate\Http\JsonResponse;

/**
 * The roles an MCP server gives its assistants.
 */
class McpServerRoleController extends Controller
{
    public function index(McpServerAddressRequest $request, McpServerAdmin $admin): JsonResponse
    {
        return response()->json($admin->roles($request->mcpServer()));
    }
}
