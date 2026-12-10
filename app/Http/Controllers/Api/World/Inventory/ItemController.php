<?php

namespace App\Http\Controllers\Api\World\Inventory;

use App\Actions\World\Inventory\DeleteItem;
use App\Actions\World\Quests\FindQuestReferences;
use App\Http\Controllers\Controller;
use App\Http\Requests\World\Inventory\SaveItemRequest;
use App\Http\Resources\World\ItemResource;
use App\Models\World\Inventory\Item;
use App\Models\World\World;
use Illuminate\Http\JsonResponse;

class ItemController extends Controller
{
    public function index(World $world, DeleteItem $deleteItem): JsonResponse
    {
        $items = $world->items()->with(['cardImage', 'sound'])->orderBy('name')->get()
            ->each(fn (Item $item) => $item->usage = $deleteItem->usage($item));

        return response()->json(ItemResource::collection($items)->resolve());
    }

    public function store(SaveItemRequest $request, World $world): JsonResponse
    {
        $item = $world->items()->create($request->attributesForItem());

        return response()->json((new ItemResource($item->load(['cardImage', 'sound'])))->resolve(), 201);
    }

    public function update(SaveItemRequest $request, World $world, Item $item): JsonResponse
    {
        $item->update($request->attributesForItem());

        return response()->json((new ItemResource($item->load(['cardImage', 'sound'])))->resolve());
    }

    public function destroy(World $world, Item $item, DeleteItem $deleteItem, FindQuestReferences $findQuestReferences): JsonResponse
    {
        $findQuestReferences->ensureItemUnused($item);

        $deleteItem->handle($item);

        return response()->json(status: 204);
    }
}
