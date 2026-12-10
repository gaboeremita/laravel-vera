<?php

namespace App\Actions\World\Narration;

use App\Exceptions\ProviderFailed;
use App\Exceptions\World\NarratorUnavailable;
use App\Models\World\Inventory\Inventory;
use App\Models\World\Inventory\InventoryItem;
use App\Models\World\Regions\Region;
use App\Models\World\World;
use App\Services\AgentLoop\Tools\World\Narration\NarrateTool;

/**
 * Judges a plain-language requirement and narrates what happens, for objects
 * and items, which have no character of their own to decide.
 */
class Narrate
{
    public function __construct(private readonly ResolveNarratorModel $resolveNarratorModel) {}

    /**
     * @param  array<string, string>  $situation  labelled facts about the attempt
     * @return array{succeeded: bool, narration: string, action: ?string}
     *
     * @throws NarratorUnavailable when the world has no narrator model and the app has no default one
     */
    public function handle(World $world, ?Region $region, array $situation): array
    {
        $tool = new NarrateTool;
        $system = collect([
            "You are the narrator of {$world->name}, a role-playing world. {$world->description}",
            $region !== null ? "The scene is {$region->name}: {$region->description}" : null,
            'You judge whether an attempt succeeds, fairly and in the spirit of the world, from what the one trying carries, where they are and what they do. You describe what happens in two to four vivid sentences in second person, revealing any information the outcome gives. Answer by calling the narrate tool.',
        ])->filter()->implode("\n\n");
        $details = collect($situation)->map(fn (string $value, string $label) => "{$label}: {$value}")->implode("\n");

        $response = $this->resolveNarratorModel->handle($world)->chat(
            messages: [['role' => 'system', 'content' => $system], ['role' => 'user', 'content' => $details]],
            tools: [['name' => $tool->name(), 'description' => $tool->description(), 'parameters' => $tool->parameters()]],
        );

        $call = collect($response->toolCalls)->firstWhere('name', $tool->name());
        if ($call === null) {
            throw new ProviderFailed('The narrator did not give a verdict. Try again.');
        }

        return $tool->handle($call->arguments);
    }

    /**
     * What someone carries, as a line for the narrator.
     */
    public function holdings(Inventory $inventory): string
    {
        $items = $inventory->items()->with('item')->get()
            ->map(fn (InventoryItem $held) => ($held->quantity === null ? 'plenty of ' : ($held->quantity > 1 ? "{$held->quantity} " : '')).$held->item->name.' ('.$held->item->description.')');
        if ($inventory->holder->countsCredits()) {
            $items->prepend($inventory->credits === null ? 'unlimited credits' : "{$inventory->credits} credits");
        }

        return $items->isEmpty() ? 'nothing' : $items->implode('; ');
    }
}
