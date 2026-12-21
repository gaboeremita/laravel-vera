<?php

namespace App\Http\Controllers\Api\Mcp;

use App\Http\Controllers\Controller;
use App\Http\Requests\Mcp\McpServerAddressRequest;
use App\Services\Mcp\McpServerCapabilities;
use Illuminate\Http\JsonResponse;

/**
 * What an MCP server offers.
 */
class McpServerCapabilityController extends Controller
{
    public function index(McpServerAddressRequest $request, McpServerCapabilities $capabilities): JsonResponse
    {
        return response()->json(['offers' => $capabilities->read($request->mcpServer())->offers()]);
    }
}
