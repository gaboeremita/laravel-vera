<?php

namespace App\Http\Controllers\Api\Assistants;

use App\Http\Controllers\Controller;
use App\Services\AgentLoop\ToolCatalog;
use Illuminate\Http\JsonResponse;

/**
 * VERA's own tools the user can pick for an assistant, in groups.
 */
class ToolController extends Controller
{
    public function index(): JsonResponse
    {
        return response()->json(ToolCatalog::GROUPS);
    }
}
