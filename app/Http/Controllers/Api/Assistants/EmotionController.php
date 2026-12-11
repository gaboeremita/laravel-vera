<?php

namespace App\Http\Controllers\Api\Assistants;

use App\Enums\Posture;
use App\Http\Controllers\Controller;
use App\Http\Resources\Assistants\EmotionResource;
use App\Http\Resources\Assistants\PoseResource;
use App\Models\Assistants\AssistantUser;
use Illuminate\Http\JsonResponse;

class EmotionController extends Controller
{
    public function index(AssistantUser $assistantUser): JsonResponse
    {
        $assistant = $assistantUser->assistant;

        return response()->json([
            'portrait_type' => $assistant->portrait_type->value,
            'hovers' => $assistant->hovers,
            'shimmers' => $assistant->shimmers,
            'vrm_url' => $assistant->vrm?->url,
            'emotions' => EmotionResource::collection($assistant->emotions()->with(['image', 'video'])->get()),
            'poses' => PoseResource::collection($assistant->poses()->with('animationFile')->where('posture', Posture::Standing)->get()),
        ]);
    }
}
