<?php

namespace App\Actions\World\Sessions;

use App\Actions\World\Inventory\ResolveInventory;
use App\Actions\World\Navigation\ResolveUserActivity;
use App\Actions\World\Residents\ApplyResidentZoneAccess;
use App\DTOs\World\WorldTurnContext;
use App\Enums\Posture;
use App\Exceptions\ChatTurnRejected;
use App\Models\Assistants\Assistant;
use App\Models\User;
use App\Models\World\World;
use App\Models\World\WorldUser;

class ResolveWorldTurnContext
{
    public function __construct(
        private readonly ApplyResidentZoneAccess $applyResidentZoneAccess,
        private readonly ResolveUserActivity $resolveUserActivity,
        private readonly ResolveInventory $resolveInventory,
    ) {}

    /**
     * Where the player chats with the assistant's resident, from what the world view sent.
     *
     * @param  array<string, mixed>  $validated  the chat request's world fields
     */
    public function handle(User $user, World $world, Assistant $assistant, array $validated, bool $creatorTurn): WorldTurnContext
    {
        $region = $world->regions()->findOrFail($validated['regionId']);

        $session = null;
        if (isset($validated['worldSessionId'])) {
            $session = WorldUser::where('world_id', $world->id)->where('user_id', $user->id)->firstOrFail()
                ->sessions()->findOrFail($validated['worldSessionId']);

            if ($session->region_id !== null && $session->region_id !== $region->id) {
                throw new ChatTurnRejected('The session is not in this region.');
            }
        }

        $resident = $world->residents()->where('assistant_id', $assistant->id)->first();
        $sessionResident = $session !== null ? $resident : null;

        return new WorldTurnContext(
            world: $world,
            region: $region,
            residentRegion: $resident !== null && ! $creatorTurn ? $this->applyResidentZoneAccess->handle($region, $resident) : $region,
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
            playerInventory: $sessionResident !== null ? $this->resolveInventory->forPlayer($session) : null,
            residentInventory: $sessionResident !== null ? $this->resolveInventory->forResident($session, $sessionResident) : null,
        );
    }
}
