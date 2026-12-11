<?php

namespace App\Http\Controllers\Api\World\Creator;

use App\Actions\World\Inventory\ResolveInventory;
use App\Actions\World\Inventory\TransferInventory;
use App\Enums\World\InventoryHolder;
use App\Http\Controllers\Controller;
use App\Models\World\Inventory\Inventory;
use App\Models\World\Inventory\InventoryItem;
use App\Models\World\Inventory\Item;
use App\Models\World\Sessions\WorldSession;
use App\Models\World\World;
use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Credits and items moved by the creator: made from nothing, taken to
 * nothing, or carried between any two holders in the session.
 */
class CreatorInventoryController extends Controller
{
    private const HOLDER_RULES = ['type' => ['required', 'in:player,resident,object'], 'residentId' => ['nullable', 'integer'], 'regionId' => ['nullable', 'integer'], 'objectId' => ['nullable', 'string', 'max:100']];

    public function __construct(
        private readonly ResolveInventory $resolveInventory,
        private readonly TransferInventory $transferInventory,
    ) {}

    public function storeCredits(Request $request, World $world, WorldSession $session): JsonResponse
    {
        $amount = $request->validate(['amount' => ['required', 'integer', 'not_in:0']])['amount'];
        $player = $this->resolveInventory->forPlayer($session);

        return $this->changingPlayer($session, function () use ($player, $amount): void {
            if ($amount > 0) {
                $this->transferInventory->handle(null, $player, $amount, [], 'granted by the creator', byCreator: true);
            } elseif ($player->credits !== null) {
                $this->transferInventory->handle($player, null, min(-$amount, $player->credits), [], 'removed by the creator', byCreator: true);
            }
        });
    }

    public function show(Request $request, World $world, WorldSession $session): JsonResponse
    {
        $request->validate($this->holderRules('holder'));
        $inventory = $this->holder($request->input('holder'), $session);

        return response()->json([
            'credits' => $inventory->credits,
            'countsCredits' => $inventory->holder->countsCredits(),
            'items' => $inventory->items()->with('item.cardImage')->get()
                ->sortBy(fn (InventoryItem $held) => $held->item->name)
                ->map(fn (InventoryItem $held) => [
                    'itemId' => $held->item_id,
                    'name' => $held->item->name,
                    'quantity' => $held->quantity,
                    'takeable' => (bool) $held->takeable,
                    'cardImageUrl' => $held->item->cardImage?->url,
                ])->values(),
        ]);
    }

    public function grant(Request $request, World $world, WorldSession $session): JsonResponse
    {
        $validated = $request->validate([...$this->holderRules('holder'), 'itemId' => ['required', 'integer'], 'quantity' => ['required', 'integer', 'min:1']]);
        $holder = $this->holder($validated['holder'], $session);
        $item = Item::availableIn($session)->findOrFail($validated['itemId']);

        return $this->changingPlayer($session, function () use ($holder, $item, $validated): void {
            $this->transferInventory->handle(null, $holder, 0, [$item->id => $validated['quantity']], 'granted by the creator', byCreator: true);
            $this->leaveTakeable($holder, $item);
        });
    }

    public function move(Request $request, World $world, WorldSession $session): JsonResponse
    {
        $validated = $request->validate([...$this->holderRules('from'), ...$this->holderRules('to'), 'itemId' => ['required', 'integer'], 'quantity' => ['required', 'integer', 'min:1']]);
        $from = $this->holder($validated['from'], $session);
        $to = $this->holder($validated['to'], $session);
        $item = Item::availableIn($session)->findOrFail($validated['itemId']);

        return $this->changingPlayer($session, function () use ($from, $to, $item, $validated): void {
            $this->transferInventory->handle($from, $to, 0, [$item->id => $validated['quantity']], 'moved by the creator', byCreator: true);
            $this->leaveTakeable($to, $item);
        });
    }

    /**
     * @return array<string, array<int, string>>
     */
    private function holderRules(string $key): array
    {
        return collect(self::HOLDER_RULES)->mapWithKeys(fn (array $rules, string $field) => ["{$key}.{$field}" => $rules])->prepend(['required', 'array'], $key)->all();
    }

    /**
     * @param  array{type: string, residentId?: ?int, regionId?: ?int, objectId?: ?string}  $holder
     */
    private function holder(array $holder, WorldSession $session): Inventory
    {
        return match ($holder['type']) {
            'player' => $this->resolveInventory->forPlayer($session),
            'resident' => $this->resolveInventory->forResident($session, $session->residents()->findOrFail((int) ($holder['residentId'] ?? 0))),
            'object' => (function () use ($holder, $session): Inventory {
                $region = $session->worldUser->world->regions()->findOrFail((int) ($holder['regionId'] ?? 0));
                abort_if($region->regionLayout()->object((string) ($holder['objectId'] ?? '')) === null, 404);

                return $this->resolveInventory->forObject($session, $region, $holder['objectId']);
            })(),
        };
    }

    /**
     * Items the creator leaves in an object can be taken out again in play.
     */
    private function leaveTakeable(Inventory $holder, Item $item): void
    {
        if ($holder->holder === InventoryHolder::Object) {
            $holder->items()->where('item_id', $item->id)->update(['takeable' => true]);
        }
    }

    /**
     * Runs a change and answers with the player's inventory and what changed in it.
     *
     * @param  Closure(): void  $change
     */
    private function changingPlayer(WorldSession $session, Closure $change): JsonResponse
    {
        $player = $this->resolveInventory->forPlayer($session);
        $before = $player->summary();
        $change();

        return response()->json($player->changesSince($before));
    }
}
