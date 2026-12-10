<?php

namespace App\Actions\World\Quests;

use App\Actions\World\Inventory\ResolveInventory;
use App\Enums\World\InventoryHolder;
use App\Models\Assistants\Assistant;
use App\Models\Assistants\Sentiment;
use App\Models\User;
use App\Models\World\Inventory\CreditTransaction;
use App\Models\World\Inventory\ItemTransfer;
use App\Models\World\Sessions\WorldSession;

/**
 * What quest and activity conditions read about a session, loaded once per
 * trigger: the player's holdings, what they know and have told, how residents
 * feel about them, what they handed residents, and how its quests went.
 */
class QuestSessionState
{
    /**
     * @param  array<int, ?int>  $itemQuantities  quantity by item id; null is unlimited
     * @param  array<int, int>  $knownFactIds
     * @param  array<int, string>  $acknowledgements  "factId:residentId"
     * @param  array<int, array<string, float>>  $sentiments  scores by sentiment name, by resident id
     * @param  array<string, int>  $itemsGiven  quantity the player handed over, by "residentId:itemId"
     * @param  array<int, int>  $creditsPaid  credits the player paid, by resident id
     */
    public function __construct(
        public readonly QuestHistory $quests,
        private readonly ?int $credits,
        private readonly array $itemQuantities,
        private readonly array $knownFactIds,
        private readonly array $acknowledgements,
        private readonly array $sentiments,
        private readonly array $itemsGiven,
        private readonly array $creditsPaid,
    ) {}

    public static function for(WorldSession $session): self
    {
        $player = app(ResolveInventory::class)->forPlayer($session);
        $residentByInventory = $session->inventories()->where('holder', InventoryHolder::Resident)->pluck('world_resident_id', 'id')->all();
        $handedOver = fn (string $model) => $model::query()
            ->where('world_session_id', $session->id)
            ->where('from_inventory_id', $player->id)
            ->whereIn('to_inventory_id', array_keys($residentByInventory));

        return new self(
            QuestHistory::for($session),
            $player->credits,
            $player->items()->pluck('quantity', 'item_id')->all(),
            $session->knownFacts()->pluck('fact_id')->all(),
            $session->factAcknowledgements()->get(['fact_id', 'world_resident_id'])->map(fn ($row) => "{$row->fact_id}:{$row->world_resident_id}")->all(),
            self::sentiments($session),
            $handedOver(ItemTransfer::class)
                ->selectRaw('to_inventory_id, item_id, sum(quantity) as total')->groupBy('to_inventory_id', 'item_id')->get()
                ->mapWithKeys(fn ($row) => [$residentByInventory[$row->to_inventory_id].':'.$row->item_id => (int) $row->total])
                ->all(),
            $handedOver(CreditTransaction::class)
                ->selectRaw('to_inventory_id, sum(amount) as total')->groupBy('to_inventory_id')->get()
                ->mapWithKeys(fn ($row) => [$residentByInventory[$row->to_inventory_id] => (int) $row->total])
                ->all(),
        );
    }

    /**
     * Whether a condition about the session holds. A kind it holds nothing
     * about never does.
     */
    public function meets(string $kind, mixed $value): bool
    {
        return match ($kind) {
            'has' => $this->holdsItem((int) ($value['item'] ?? 0), (int) ($value['atLeast'] ?? 1)),
            'credits' => $this->credits === null || $this->credits >= (int) ($value['atLeast'] ?? 0),
            'knows' => in_array((int) $value, $this->knownFactIds, true),
            'acknowledged' => in_array((int) ($value['fact'] ?? 0).':'.(int) ($value['resident'] ?? 0), $this->acknowledgements, true),
            'flag' => is_array($value) && $this->quests->endedWithFlag((string) ($value['quest'] ?? ''), (string) ($value['name'] ?? '')),
            'sentiment' => $this->withinBounds($this->sentiment((int) ($value['resident'] ?? 0), (string) ($value['kind'] ?? '')), $value),
            'questState' => $this->quests->stateOf((string) ($value['quest'] ?? '')) === ($value['state'] ?? null),
            'declinedTimes' => $this->quests->declinedTimes((string) ($value['quest'] ?? '')) >= (int) ($value['atLeast'] ?? 1),
            'gaveTo' => $this->gaveTo((int) ($value['resident'] ?? 0), (int) ($value['item'] ?? 0)) >= (int) ($value['atLeast'] ?? 1),
            'spentWith' => $this->spentWith((int) ($value['resident'] ?? 0)) >= (int) ($value['atLeast'] ?? 1),
            default => false,
        };
    }

    /**
     * How many of the item the player holds: 0 when none, null when unlimited.
     */
    public function quantityOf(int $itemId): ?int
    {
        return array_key_exists($itemId, $this->itemQuantities) ? $this->itemQuantities[$itemId] : 0;
    }

    /**
     * The player's credits; null when unlimited.
     */
    public function credits(): ?int
    {
        return $this->credits;
    }

    /**
     * How the resident feels about the player in one sentiment; one that
     * never moved sits where every resident starts, at 0.
     */
    public function sentiment(int $residentId, string $kind): float
    {
        return (float) ($this->sentiments[$residentId][$kind] ?? 0);
    }

    public function gaveTo(int $residentId, int $itemId): int
    {
        return $this->itemsGiven["{$residentId}:{$itemId}"] ?? 0;
    }

    public function spentWith(int $residentId): int
    {
        return $this->creditsPaid[$residentId] ?? 0;
    }

    private function holdsItem(int $itemId, int $atLeast): bool
    {
        $quantity = $this->quantityOf($itemId);

        return $quantity === null || $quantity >= max(1, $atLeast);
    }

    /**
     * @param  array{atLeast?: float|int, atMost?: float|int}  $bounds
     */
    private function withinBounds(float $sentiment, array $bounds): bool
    {
        return (! isset($bounds['atLeast']) || $sentiment >= $bounds['atLeast'])
            && (! isset($bounds['atMost']) || $sentiment <= $bounds['atMost']);
    }

    /**
     * The scores of the user's chats in the session, by the resident they
     * talk to.
     *
     * @return array<int, array<string, float>>
     */
    private static function sentiments(WorldSession $session): array
    {
        $residentByAssistant = $session->worldUser->world->residents()->pluck('id', 'assistant_id')->all();

        return Sentiment::query()
            ->join('conversations', 'conversations.id', '=', 'sentiments.conversation_id')
            ->where('conversations.world_session_id', $session->id)
            ->where('conversations.owner_type', (new User)->getMorphClass())
            ->where('conversations.counterpart_type', (new Assistant)->getMorphClass())
            ->get(['sentiments.values', 'conversations.counterpart_id'])
            ->filter(fn (Sentiment $sentiment) => isset($residentByAssistant[$sentiment->counterpart_id]))
            ->mapWithKeys(fn (Sentiment $sentiment) => [$residentByAssistant[$sentiment->counterpart_id] => $sentiment->values ?? []])
            ->all();
    }
}
