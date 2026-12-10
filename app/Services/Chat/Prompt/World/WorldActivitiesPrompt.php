<?php

namespace App\Services\Chat\Prompt\World;

use App\Actions\World\Residents\DescribeSurroundings;
use App\Contracts\PromptContributor;
use App\Directors\PromptDirector;
use App\DTOs\ChatTurnContext;
use App\Enums\TurnSection;

class WorldActivitiesPrompt implements PromptContributor
{
    public function __construct(private readonly DescribeSurroundings $describeSurroundings) {}

    /**
     * What the resident can do from where they stand.
     */
    public function contribute(ChatTurnContext $turn, PromptDirector $director): void
    {
        $world = $turn->world();
        $point = $world?->residentPoint();

        if ($point === null || ! $world->hasZones()) {
            return;
        }

        $director->addToTurn(TurnSection::CurrentState, 'available activities', $this->describeSurroundings->availableActivities(
            $world->residentRegion,
            $turn->assistant,
            $point,
            $world->occupiedSpots,
            $world->residentPosture,
            $world->positions['user'] ?? null,
            $world->userSpotId,
        ));
    }
}
