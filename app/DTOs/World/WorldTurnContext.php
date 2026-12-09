<?php

namespace App\DTOs\World;

use App\Enums\Posture;
use App\Models\World\Inventory\Inventory;
use App\Models\World\Regions\Region;
use App\Models\World\Residents\WorldResident;
use App\Models\World\Sessions\WorldSession;
use App\Models\World\World;

/**
 * Where the player and the resident they talk to are in a world, for a chat turn there.
 */
class WorldTurnContext
{
    /**
     * @param  ?WorldResident  $resident  the assistant's resident in this world
     * @param  Region  $residentRegion  the region as far as the resident may go this turn
     * @param  ?array{user?: array{x: float, y: float, z: float}, residents?: array<int|string, array{x: float, y: float, z: float}>}  $positions
     * @param  array<int, string>  $occupiedSpots
     * @param  array<int, array{spotId: string, holders: array<int, string>}>  $stackedSpots
     * @param  ?array{posture: string, object: ?array, activity: ?array}  $userActivity
     * @param  ?array{posture: string, object: ?array, activity: ?array}  $residentActivity
     * @param  bool  $creatorTurn  whether the creator gives commands this turn
     */
    public function __construct(
        public readonly World $world,
        public readonly Region $region,
        public readonly Region $residentRegion,
        public readonly ?WorldSession $session,
        public readonly ?WorldResident $resident,
        public readonly ?array $positions,
        public readonly Posture $residentPosture,
        public readonly array $occupiedSpots,
        public readonly array $stackedSpots,
        public readonly ?array $userActivity,
        public readonly ?array $residentActivity,
        public readonly ?string $userSpotId,
        public readonly bool $creatorTurn,
        public readonly ?Inventory $playerInventory,
        public readonly ?Inventory $residentInventory,
    ) {}

    /**
     * @return ?array{x: float, y: float, z: float}
     */
    public function residentPoint(): ?array
    {
        return $this->resident !== null ? ($this->positions['residents'][$this->resident->id] ?? null) : null;
    }

    /**
     * The resident in a session the player is playing, where they keep inventory, facts and quests.
     */
    public function sessionResident(): ?WorldResident
    {
        return $this->session !== null ? $this->resident : null;
    }

    public function hasZones(): bool
    {
        return ! empty($this->region->layout['zones']);
    }
}
