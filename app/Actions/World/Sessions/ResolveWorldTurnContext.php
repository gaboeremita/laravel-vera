<?php

namespace App\Actions\World\Sessions;

use App\Actions\World\Inventory\ResolveInventory;
use App\Actions\World\Navigation\ResolveUserActivity;
use App\Actions\World\Residents\ApplyResidentZoneAccess;
use App\DTOs\World\WorldTurnContext;
use App\Enums\Posture;
use App\Exceptions\ChatTurnRejected;
use App\Models\World\Residents\WorldResident;
use App\Models\World\Sessions\WorldSession;

class ResolveWorldTurnContext
{
    public function __construct(
        private readonly ApplyResidentZoneAccess $applyResidentZoneAccess,
        private readonly ResolveUserActivity $resolveUserActivity,
        private readonly ResolveInventory $resolveInventory,
    ) {}

    /**
     * Where the player chats with the resident, from what the world view sent.
     *
     * @param  array<string, mixed>  $validated  the chat request's world fields
     *
     * @throws ChatTurnRejected
     */
    public function handle(WorldSession $session, WorldResident $resident, array $validated, bool $creatorTurn): WorldTurnContext
    {
        $world = $session->worldUser->world;
        $region = $world->regions()->findOrFail($validated['regionId']);
        if ($session->region_id !== null && $session->region_id !== $region->id) {
            throw new ChatTurnRejected('The session is not in this region.');
        }

        return new WorldTurnContext(
            world: $world,
            region: $region,
            residentRegion: ! $creatorTurn ? $this->applyResidentZoneAccess->handle($region, $resident) : $region,
            session: $session,
            resident: $resident,
            positions: $validated['positions'] ?? null,
            residentPosture: Posture::from($validated['residentPosture'] ?? Posture::Standing->value),
            occupiedSpots: $validated['occupiedSpots'] ?? [],
            stackedSpots: $validated['stackedSpots'] ?? [],
            userActivity: $this->resolveUserActivity->handle($region, $validated['userState'] ?? null),
            residentActivity: $this->resolveUserActivity->handle($region, $validated['residentState'] ?? null, 'residentState'),
            userSpotId: $validated['userState']['spotId'] ?? null,
            creatorTurn: $creatorTurn,
            playerInventory: $this->resolveInventory->forPlayer($session),
            residentInventory: $this->resolveInventory->forResident($session, $resident),
        );
    }
}
