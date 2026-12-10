<?php

namespace App\Http\Controllers\Api\World\Inventory;

use App\Actions\World\Facts\LearnFact;
use App\Actions\World\Inventory\ResolveInventory;
use App\Actions\World\Inventory\TransferInventory;
use App\Actions\World\Narration\Narrate;
use App\Enums\World\RevealSource;
use App\Http\Controllers\Controller;
use App\Models\World\Inventory\Inventory;
use App\Models\World\Inventory\Item;
use App\Models\World\Sessions\WorldSession;
use App\Models\World\World;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ItemUseController extends Controller
{
    public function __construct(
        private readonly ResolveInventory $resolveInventory,
        private readonly TransferInventory $transferInventory,
        private readonly Narrate $narrate,
    ) {}

    public function examine(World $world, WorldSession $session, int $item, LearnFact $learnFact): JsonResponse
    {
        $player = $this->resolveInventory->forPlayer($session);
        $held = $this->heldItem($player, $item);
        if ($held === null) {
            return response()->json(['message' => 'You are not carrying that.'], 422);
        }

        $verdict = $this->narrate->handle($world, $session->region, array_filter([
            'Who' => $player->displayName(),
            'Doing' => "examining the {$held->name} ({$held->description})",
            'What examining it reveals' => $held->contents ?: 'nothing more than what is plain to see',
            'What they learn from it' => $held->revealsFact?->content,
            'Verdict' => 'this always succeeds; describe what they find',
        ]));

        $learned = $held->revealsFact !== null
            ? $learnFact->fromTheWorld($session, $held->revealsFact, RevealSource::Item, $held->name, $verdict['narration'])
            : null;

        return response()->json(['narration' => $verdict['narration'], 'succeeded' => true, 'learnedFacts' => $learned !== null ? [$learned->toPayload()] : []]);
    }

    public function use(Request $request, World $world, WorldSession $session, int $item): JsonResponse
    {
        $attempt = $request->validate(['attempt' => ['nullable', 'string', 'max:500']])['attempt'] ?? null;
        $player = $this->resolveInventory->forPlayer($session);
        $held = $this->heldItem($player, $item);
        if ($held === null) {
            return response()->json(['message' => 'You are not carrying that.'], 422);
        }
        $before = $player->summary();

        $verdict = filled($held->use_requirement)
            ? $this->narrate->handle($world, $session->region, [
                'Who' => $player->displayName(),
                'Doing' => "using the {$held->name} ({$held->description})",
                'Requirement' => $held->use_requirement,
                'What examining it reveals' => $held->contents ?: 'nothing more than what is plain to see',
                "{$player->displayName()} carries" => $this->narrate->holdings($player),
                'What they do or say' => $attempt ?: 'nothing in particular',
            ])
            : ['succeeded' => true, 'narration' => "You use the {$held->name}."];

        if ($verdict['succeeded']) {
            DB::transaction(function () use ($held, $player): void {
                if ($held->consumed_on_use) {
                    $this->transferInventory->handle($player, null, 0, [$held->id => 1], "used {$held->name}");
                }
                $releases = collect($held->releases_items ?? [])->mapWithKeys(fn (array $entry) => [(int) $entry['itemId'] => (int) $entry['quantity']])->all();
                $this->transferInventory->handle(null, $player, $held->releases_credits, $releases, $held->name);
            });
        }

        return response()->json([...$verdict, ...$player->changesSince($before)]);
    }

    /**
     * The item, when the player carries it.
     */
    private function heldItem(Inventory $player, int $itemId): ?Item
    {
        return $player->items()->with('item')->where('item_id', $itemId)->first()?->item;
    }
}
