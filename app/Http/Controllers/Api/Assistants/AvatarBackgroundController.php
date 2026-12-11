<?php

namespace App\Http\Controllers\Api\Assistants;

use App\Http\Controllers\Controller;
use App\Jobs\GenerateAvatarBackground;
use App\Models\Assistants\AssistantUser;
use App\Models\Conversations\Conversation;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Cache;

class AvatarBackgroundController extends Controller
{
    public function show(AssistantUser $assistantUser, Conversation $conversation): JsonResponse
    {
        $status = Cache::get(GenerateAvatarBackground::progressKeyFor($conversation->id));

        return response()->json([
            'in_progress' => $status !== null,
            'status' => $status,
            'background' => Cache::get(GenerateAvatarBackground::cacheKeyFor($conversation->id)),
        ]);
    }
}
