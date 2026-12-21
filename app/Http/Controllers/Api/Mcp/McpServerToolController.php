<?php

namespace App\Http\Controllers\Api\Mcp;

use App\Http\Controllers\Controller;
use App\Http\Requests\Mcp\McpServerAddressRequest;
use App\Services\Mcp\McpServerTools;
use Illuminate\Http\JsonResponse;

/**
 * The tools an MCP server lists for VERA's own token.
 */
class McpServerToolController extends Controller
{
    public function index(McpServerAddressRequest $request, McpServerTools $tools): JsonResponse
    {
        return response()->json($tools->ofServer($request->mcpServer()));
    }
}
