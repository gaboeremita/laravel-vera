<?php

namespace App\Http\Controllers\Api\World\Inventory;

use App\Actions\World\Inventory\ResolveInventory;
use App\Actions\World\Inventory\TransferInventory;
use App\Exceptions\World\InsufficientInventory;
use App\Http\Controllers\Controller;
use App\Models\World\Inventory\CreditTransaction;
use App\Models\World\Inventory\InventoryItem;
use App\Models\World\Residents\WorldResident;
use App\Models\World\Sessions\WorldSession;
use App\Models\World\World;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class InventoryController extends Controller
{
    public function show(World $world, WorldSession $session, ResolveInventory $resolveInventory): JsonResponse
    {
        return response()->json($resolveInventory->forPlayer($session)->summary());
    }

    /**
     * Every credit change involving the player in the session, newest first.
     */
    public function creditHistory(World $world, WorldSession $session, ResolveInventory $resolveInventory): JsonResponse
    {
        $player = $resolveInventory->forPlayer($session);

        return response()->json($session->creditTransactions()
            ->where(fn ($query) => $query->where('from_inventory_id', $player->id)->orWhere('to_inventory_id', $player->id))
            ->latest('id')
            ->get()
            ->map(fn (CreditTransaction $transaction) => [
                'amount' => $transaction->amount,
                'direction' => $transaction->to_inventory_id === $player->id ? 'in' : 'out',
                'counterpart' => $transaction->to_inventory_id === $player->id ? $transaction->from_name : $transaction->to_name,
                'reason' => $transaction->reason,
                'createdAt' => $transaction->created_at->toIso8601String(),
            ]));
    }

    /**
     * What the player can take from an object right now.
     */
    public function object(Request $request, World $world, WorldSession $session, string $object, ResolveInventory $resolveInventory): JsonResponse
    {
        $region = $world->regions()->findOrFail($request->integer('regionId'));
        abort_if($region->regionLayout()->object($object) === null, 404);

        $takeable = $resolveInventory->forObject($session, $region, $object)->items()->where('takeable', true)->with('item.cardImage')->get()
            ->map(fn (InventoryItem $held) => ['itemId' => $held->item_id, 'name' => $held->item->name, 'quantity' => $held->quantity, 'cardImageUrl' => $held->item->cardImage?->url])
            ->sortBy('name')->values();

        return response()->json(['takeable' => $takeable]);
    }

    public function take(Request $request, World $world, WorldSession $session, string $object, ResolveInventory $resolveInventory, TransferInventory $transferInventory): JsonResponse
    {
        $validated = $request->validate(['regionId' => ['required', 'integer'], 'itemId' => ['required', 'integer']]);
        $region = $world->regions()->findOrFail($validated['regionId']);
        abort_if($region->regionLayout()->object($object) === null, 404);

        $objectInventory = $resolveInventory->forObject($session, $region, $object);
        if (! $objectInventory->items()->where('item_id', $validated['itemId'])->where('takeable', true)->exists()) {
            return response()->json(['message' => 'There is none of that left to take here.'], 422);
        }

        $player = $resolveInventory->forPlayer($session);
        $before = $player->summary();
        try {
            $transferInventory->handle($objectInventory, $player, 0, [(int) $validated['itemId'] => 1], 'taken');
        } catch (InsufficientInventory) {
            return response()->json(['message' => 'There is none of that left to take here.'], 422);
        }

        return response()->json($player->changesSince($before));
    }

    /**
     * The items a vendor has for sale; nothing for a resident who sells nothing.
     */
    public function goods(World $world, WorldSession $session, WorldResident $resident, ResolveInventory $resolveInventory): JsonResponse
    {
        return response()->json($resolveInventory->forResident($session, $resident)->summary(forSaleOnly: true)['items']);
    }
}
