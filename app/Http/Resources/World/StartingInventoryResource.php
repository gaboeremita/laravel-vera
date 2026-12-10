<?php

namespace App\Http\Resources\World;

use App\Models\World\Inventory\StartingInventory;
use App\Models\World\Inventory\StartingInventoryItem;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin StartingInventory
 */
class StartingInventoryResource extends JsonResource
{
    /**
     * @return array{credits: ?int, items: array<int, array{itemId: int, quantity: ?int, forSale: bool, takeable: bool}>}
     */
    public function toArray(Request $request): array
    {
        return [
            'credits' => $this->credits,
            'items' => $this->items->map(fn (StartingInventoryItem $entry) => [
                'itemId' => $entry->item_id,
                'quantity' => $entry->quantity,
                'forSale' => $entry->for_sale,
                'takeable' => $entry->takeable,
            ])->values()->all(),
        ];
    }
}
