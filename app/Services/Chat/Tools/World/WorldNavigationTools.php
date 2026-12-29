<?php

namespace App\Services\Chat\Tools\World;

use App\Contracts\ChoosesReplyAction;
use App\Contracts\ToolProvider;
use App\DTOs\ChatTurnContext;
use App\Enums\AssistantKind;
use App\Exceptions\ChatTurnRejected;
use App\Services\AgentLoop\Tools\World\Activities\ActivityGate;
use App\Services\AgentLoop\Tools\World\ResidentPoses;
use App\Services\AgentLoop\Tools\World\WorldPlaces;
use App\Services\AgentLoop\Tools\World\WorldToolbox;

class WorldNavigationTools implements ChoosesReplyAction, ToolProvider
{
    private ?WorldToolbox $toolbox = null;

    public function tools(ChatTurnContext $turn): array
    {
        $world = $turn->world();
        if ($world === null || ! $world->hasZones()) {
            return [];
        }

        if ($turn->assistant->kind !== AssistantKind::WorldNpc && ! $turn->supportsTools()) {
            throw new ChatTurnRejected('Assistants living in a world need a model that supports tool calling. Choose one in this assistant\'s settings.');
        }

        $point = $world->residentPoint();
        $activityGate = $world->creatorTurn ? null : new ActivityGate(
            $world->region,
            $world->residentInventory,
            $world->region->regionLayout()->residentIdsInRoom($point, $world->positions['residents'] ?? []),
        );

        $this->toolbox = new WorldToolbox(
            new WorldPlaces($world->residentRegion, $point, $world->occupiedSpots, $activityGate),
            new ResidentPoses($turn->assistant->posturesByPoseName()),
            $turn->assistant->body,
            staysAtPost: ! $world->creatorTurn && $world->resident->staysAtPost(),
            picked: $turn->assistant->toolNames(),
        );

        return $this->toolbox->tools();
    }

    public function chosenAction(): ?array
    {
        return $this->toolbox?->chosenAction();
    }
}
