<?php

namespace App\Http\Controllers\Api\World\Regions;

use App\Http\Controllers\Controller;
use App\Models\World\Regions\Region;
use App\Models\World\World;
use App\Traits\ManagesImages;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class RegionImageController extends Controller
{
    use ManagesImages;

    public function storeCard(Request $request, World $world, Region $region): JsonResponse
    {
        return $this->storeImage($request, $region->cardImage(), "regions/{$region->id}/card", ['role' => 'card']);
    }

    public function destroyCard(World $world, Region $region): JsonResponse
    {
        return $this->destroyImage($region->cardImage, 'Card image');
    }

    public function storePortrait(Request $request, World $world, Region $region): JsonResponse
    {
        return $this->storeImage($request, $region->portraitImage(), "regions/{$region->id}/portrait", ['role' => 'portrait']);
    }

    public function destroyPortrait(World $world, Region $region): JsonResponse
    {
        return $this->destroyImage($region->portraitImage, 'Portrait image');
    }
}
