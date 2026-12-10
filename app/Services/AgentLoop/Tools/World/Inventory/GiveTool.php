<?php

namespace App\Services\AgentLoop\Tools\World\Inventory;

use App\Actions\World\Inventory\DescribeHandover;
use App\Actions\World\Inventory\TransferInventory;
use App\Contracts\AgentTool;
use App\Helpers\Names;
use App\Models\World\Inventory\Inventory;
use App\Models\World\Inventory\InventoryItem;
use Illuminate\Database\Eloquent\Collection;
use RuntimeException;

class GiveTool implements AgentTool
{
    /** @var array<int, array{credits: int, items: array<int, int>}> */
    public array $given = [];

    public function __construct(
        private readonly Inventory $giver,
        private readonly Inventory $receiver,
        private readonly string $receiverName,
        private readonly TransferInventory $transferInventory,
        private readonly DescribeHandover $describeHandover,
        private readonly bool $withCredits = true,
    ) {}

    public function name(): string
    {
        return 'give';
    }

    public function description(): string
    {
        if (! $this->withCredits) {
            return "Hands {$this->receiverName} items you carry, right now, for free. Items change hands only through this tool: call it in the same reply whenever you give, serve, sell or trade, and say what you hand over in your reply as well.";
        }

        return "Hands {$this->receiverName} credits or items you carry, right now. Credits and items change hands only through this tool: call it in the same reply whenever you give, pay, sell, reward or trade, including once {$this->receiverName} has paid you, and say what you hand over in your reply as well.";
    }

    public function parameters(): array
    {
        $names = $this->givable()->map(fn (InventoryItem $held) => $held->item->name)->values()->all();

        $credits = $this->withCredits ? ['credits' => ['type' => 'integer', 'minimum' => 0, 'description' => 'How many credits to hand over.']] : [];

        return [
            'type' => 'object',
            'properties' => [
                ...$credits,
                'items' => [
                    'type' => 'array',
                    'items' => [
                        'type' => 'object',
                        'properties' => [
                            'item' => ['type' => 'string', ...($names !== [] ? ['enum' => $names] : []), 'description' => 'The name of an item you carry.'],
                            'quantity' => ['type' => 'integer', 'minimum' => 1],
                        ],
                        'required' => ['item', 'quantity'],
                    ],
                ],
            ],
        ];
    }

    public function handle(array $arguments): array
    {
        $credits = $this->withCredits ? max(0, (int) ($arguments['credits'] ?? 0)) : 0;
        $items = [];
        foreach ($arguments['items'] ?? [] as $entry) {
            $held = $this->givable()->first(fn (InventoryItem $candidate) => Names::same($candidate->item->name, (string) ($entry['item'] ?? '')));
            if ($held === null) {
                throw new RuntimeException(sprintf('You carry no "%s".', $entry['item'] ?? ''));
            }
            $items[$held->item_id] = ($items[$held->item_id] ?? 0) + max(1, (int) ($entry['quantity'] ?? 1));
        }
        if ($credits === 0 && $items === []) {
            throw new RuntimeException($this->withCredits ? 'Name the credits or items to hand over.' : 'Name the items to hand over.');
        }

        $this->transferInventory->handle($this->giver, $this->receiver, $credits, $items, 'gift');
        $this->given[] = ['credits' => $credits, 'items' => $items];

        return ['status' => 'given', 'note' => "You handed {$this->receiverName} ".$this->describeHandover->handle($credits, $items).'.'];
    }

    /**
     * What the giver carries that changes hands by gift: an item with an offering
     * assistant reaches anyone only through their offer.
     *
     * @return Collection<int, InventoryItem>
     */
    private function givable(): Collection
    {
        return $this->giver->items()->whereHas('item', fn ($query) => $query->whereNull('offered_by_assistant_id'))->with('item')->get();
    }

    public function timeoutSeconds(): int
    {
        return config('agent.tool_timeout');
    }

    public function retryAttempts(): int
    {
        return 1;
    }
}
