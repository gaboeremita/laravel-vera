<?php

namespace App\Http\Controllers\Api\World;

use App\Http\Controllers\Controller;
use App\Models\World\World;
use App\Traits\ManagesImages;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class WorldImageController extends Controller
{
    use ManagesImages;

    public function storeCard(Request $request, World $world): JsonResponse
    {
        return $this->storeImage($request, $world->cardImage(), "worlds/{$world->id}/card", ['role' => 'card']);
    }

    public function destroyCard(World $world): JsonResponse
    {
        return $this->destroyImage($world->cardImage, 'Card image');
    }

    public function storePortrait(Request $request, World $world): JsonResponse
    {
        return $this->storeImage($request, $world->portraitImage(), "worlds/{$world->id}/portrait", ['role' => 'portrait']);
    }

    public function destroyPortrait(World $world): JsonResponse
    {
        return $this->destroyImage($world->portraitImage, 'Portrait image');
    }
}
