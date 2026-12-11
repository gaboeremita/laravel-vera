<?php

namespace App\Http\Controllers\Api\World\Inventory;

use App\Http\Controllers\Controller;
use App\Models\World\Inventory\Item;
use App\Models\World\World;
use App\Traits\ManagesImages;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ItemImageController extends Controller
{
    use ManagesImages;

    public function storeCard(Request $request, World $world, Item $item): JsonResponse
    {
        return $this->storeImage($request, $item->cardImage(), "worlds/{$world->id}/items/{$item->id}/card", ['role' => 'card']);
    }

    public function destroyCard(World $world, Item $item): JsonResponse
    {
        return $this->destroyImage($item->cardImage, 'Card image');
    }
}
