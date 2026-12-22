<?php

namespace App\Http\Controllers\Api\Mcp;

use App\Http\Controllers\Controller;
use App\Http\Requests\Mcp\McpServerAddressRequest;
use App\Services\Mcp\McpServerListing;
use Illuminate\Http\JsonResponse;

/**
 * The tools and skills an MCP server lists for VERA's own token.
 */
class McpServerToolController extends Controller
{
    public function index(McpServerAddressRequest $request, McpServerListing $listing): JsonResponse
    {
        return response()->json($listing->ofServer($request->mcpServer()));
    }
}
