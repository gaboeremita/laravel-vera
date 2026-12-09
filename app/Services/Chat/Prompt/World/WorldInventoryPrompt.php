<?php

namespace App\Services\Chat\Prompt\World;

use App\Actions\World\Inventory\BuildInventoryPrompt;
use App\Contracts\PromptContributor;
use App\Directors\PromptDirector;
use App\DTOs\ChatTurnContext;
use App\Enums\TurnSection;

class WorldInventoryPrompt implements PromptContributor
{
    public function __construct(private readonly BuildInventoryPrompt $buildInventoryPrompt) {}

    public function contribute(ChatTurnContext $turn, PromptDirector $director): void
    {
        $inventory = $turn->world()?->residentInventory;

        if ($inventory !== null && $turn->assistant->body->trades()) {
            $director->addToTurn(TurnSection::CurrentState, 'inventory', $this->buildInventoryPrompt->handle($inventory));
        }
    }
}
