<?php

namespace App\Services\Chat\Tools\World;

use App\Actions\World\Navigation\ResolveWorldState;
use App\Contracts\ChoosesReplyAction;
use App\Contracts\ToolProvider;
use App\DTOs\ChatTurnContext;
use App\Enums\AssistantKind;
use App\Exceptions\ChatTurnRejected;
use App\Models\World\Residents\WorldResident;
use App\Services\AgentLoop\Tools\World\Activities\ActivityGate;
use App\Services\AgentLoop\Tools\World\WorldToolbox;
use Illuminate\Database\Eloquent\ModelNotFoundException;

class WorldNavigationTools implements ChoosesReplyAction, ToolProvider
{
    private ?WorldToolbox $toolbox = null;

    public function __construct(private readonly ResolveWorldState $resolveWorldState) {}

    public function tools(ChatTurnContext $turn): array
    {
        $world = $turn->world();
        if ($world === null || ! $world->hasZones()) {
            return [];
        }

        if ($turn->assistant->kind !== AssistantKind::WorldNpc && ! $turn->supportsTools()) {
            throw new ChatTurnRejected('Assistants living in a world need a model that supports tool calling. Choose one in this assistant\'s settings.');
        }

        $resident = $world->resident ?? throw (new ModelNotFoundException)->setModel(WorldResident::class);
        $point = $world->residentPoint();

        $this->toolbox = new WorldToolbox(
            $world->residentRegion,
            $point !== null ? $this->resolveWorldState->locate($world->residentRegion->layout, $point)['zoneChain'] : [],
            occupiedSpots: $world->occupiedSpots,
            posePostures: $turn->assistant->posturesByPoseName(),
            residentPoint: $point,
            staysAtPost: ! $world->creatorTurn && $resident->staysAtPost(),
            body: $turn->assistant->body,
        );

        if ($world->residentInventory !== null && ! $world->creatorTurn) {
            $residentIdsInRoom = $point !== null ? $this->resolveWorldState->residentIdsInRoom($world->region->layout ?? [], $point, $world->positions['residents'] ?? []) : [];
            $this->toolbox->withActivityGate(new ActivityGate($world->region, $world->residentInventory, $residentIdsInRoom));
        }

        return $this->toolbox->tools();
    }

    public function chosenAction(): ?array
    {
        return $this->toolbox?->chosenAction();
    }
}
