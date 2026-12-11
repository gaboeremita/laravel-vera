<?php

namespace App\Models\World\Inventory;

use App\Enums\World\InventoryHolder;
use App\Models\World\Regions\Region;
use App\Models\World\Residents\WorldResident;
use App\Models\World\Sessions\WorldSession;
use Database\Factories\World\Inventory\InventoryFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * What one holder has in one session. A null credits balance or item quantity is unlimited;
 * a resident's credits are always null, since only the player and objects keep a balance.
 */
#[Fillable(['world_session_id', 'holder', 'world_resident_id', 'region_id', 'object_id', 'credits'])]
class Inventory extends Model
{
    /** @use HasFactory<InventoryFactory> */
    use HasFactory;

    protected function casts(): array
    {
        return ['holder' => InventoryHolder::class, 'credits' => 'integer'];
    }

    public function worldSession(): BelongsTo
    {
        return $this->belongsTo(WorldSession::class);
    }

    public function worldResident(): BelongsTo
    {
        return $this->belongsTo(WorldResident::class);
    }

    public function region(): BelongsTo
    {
        return $this->belongsTo(Region::class);
    }

    public function items(): HasMany
    {
        return $this->hasMany(InventoryItem::class);
    }

    public function isVendor(): bool
    {
        return $this->holder === InventoryHolder::Resident && $this->items()->where('for_sale', true)->exists();
    }

    /**
     * @return array{credits: ?int, items: array<int, array{itemId: int, name: string, description: string, quantity: ?int, basePrice: ?int, cardImageUrl: ?string, soundUrl: ?string, soundHash: ?string, canExamine: bool, canUse: bool}>}
     */
    public function summary(bool $forSaleOnly = false): array
    {
        $items = $this->items()->with(['item.cardImage', 'item.sound', 'item.madeBy.assistant'])->when($forSaleOnly, fn ($query) => $query->where('for_sale', true))->get();

        return [
            'credits' => $this->credits,
            'items' => $items->sortBy(fn (InventoryItem $held) => $held->item->name)->map(fn (InventoryItem $held) => [
                'itemId' => $held->item_id,
                'name' => $held->item->name,
                'description' => $held->item->description,
                'quantity' => $held->quantity,
                'basePrice' => $held->item->base_price,
                'cardImageUrl' => $held->item->cardImage?->url,
                'madeBy' => $held->item->madeBy?->assistant->name,
                'soundUrl' => $held->item->sound?->url(),
                'soundHash' => $held->item->sound?->hash,
                'canExamine' => filled($held->item->contents),
                'canUse' => filled($held->item->use_requirement) || $held->item->releases_credits > 0 || ! empty($held->item->releases_items),
            ])->values()->all(),
        ];
    }

    /**
     * What it holds now, and what changed in it since an earlier summary.
     *
     * @param  array{credits: ?int, items: array<int, array{itemId: int, name: string, quantity: ?int}>}  $before
     * @return array{inventory: array{credits: ?int, items: array<int, array<string, mixed>>}, changes: array{credits: int, items: array<int, array{itemId: int, name: string, delta: int}>}}
     */
    public function changesSince(array $before): array
    {
        $after = $this->fresh()->summary();

        return ['inventory' => $after, 'changes' => $this->changesBetween($before, $after)];
    }

    /**
     * The signed difference between two summaries of the same inventory.
     *
     * @param  array{credits: ?int, items: array<int, array{itemId: int, name: string, quantity: ?int}>}  $before
     * @param  array{credits: ?int, items: array<int, array{itemId: int, name: string, quantity: ?int}>}  $after
     * @return array{credits: int, items: array<int, array{itemId: int, name: string, delta: int}>}
     */
    private function changesBetween(array $before, array $after): array
    {
        $quantities = fn (array $summary) => collect($summary['items'])->keyBy('itemId');
        $was = $quantities($before);
        $now = $quantities($after);

        $items = $was->keys()->merge($now->keys())->unique()->map(fn (int $itemId) => [
            'itemId' => $itemId,
            'name' => ($now[$itemId] ?? $was[$itemId])['name'],
            'delta' => (int) ($now[$itemId]['quantity'] ?? 0) - (int) ($was[$itemId]['quantity'] ?? 0),
        ])->filter(fn (array $change) => $change['delta'] !== 0)->values()->all();

        return ['credits' => (int) $after['credits'] - (int) $before['credits'], 'items' => $items];
    }

    public function displayName(): string
    {
        return match ($this->holder) {
            InventoryHolder::Player => $this->worldSession->worldUser->user->name,
            InventoryHolder::Resident => $this->worldResident->assistant->name,
            InventoryHolder::Object => $this->region->regionLayout()->object($this->object_id)['name'] ?? $this->object_id,
        };
    }
}
