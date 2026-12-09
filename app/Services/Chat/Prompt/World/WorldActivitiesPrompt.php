<?php

namespace App\Services\Chat\Prompt\World;

use App\Actions\World\Navigation\ResolveWorldState;
use App\Actions\World\Residents\BuildResidentWorldPrompt;
use App\Contracts\PromptContributor;
use App\Directors\PromptDirector;
use App\DTOs\ChatTurnContext;
use App\Enums\TurnSection;

class WorldActivitiesPrompt implements PromptContributor
{
    public function __construct(
        private readonly BuildResidentWorldPrompt $buildResidentWorldPrompt,
        private readonly ResolveWorldState $resolveWorldState,
    ) {}

    /**
     * What the resident can do from where they stand.
     */
    public function contribute(ChatTurnContext $turn, PromptDirector $director): void
    {
        $world = $turn->world();
        $point = $world?->residentPoint();

        if ($world?->sessionResident() === null || $point === null || ! $world->hasZones()) {
            return;
        }

        $director->addToTurn(TurnSection::CurrentState, 'available activities', $this->buildResidentWorldPrompt->availableActivities(
            $world->residentRegion,
            $turn->assistant,
            $this->resolveWorldState->locate($world->residentRegion->layout, $point),
            $world->occupiedSpots,
            $world->residentPosture,
            $world->positions['user'] ?? null,
            $world->userSpotId,
        ));
    }
}
