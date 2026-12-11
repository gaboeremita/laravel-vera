<?php

namespace App\Actions\World\Creator;

use App\Actions\World\Quests\AnnounceZonesEntered;
use App\Actions\World\Residents\PlaceResident;
use App\Actions\World\Residents\ResolveResidentRegion;
use App\Events\World\Quests\PlayerEnteredRegion;
use App\Models\World\Regions\Region;
use App\Models\World\Residents\WorldResident;
use App\Models\World\Sessions\WorldSession;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Moves the session, and the residents following the player, to a zone, a
 * passage's arrival point or the spawn in any region, as the creator directs.
 * Arriving counts as entering the region and the zones there.
 */
class TravelAsCreator
{
    public function __construct(
        private readonly ResolveResidentRegion $resolveResidentRegion,
        private readonly PlaceResident $placeResident,
        private readonly AnnounceZonesEntered $announceZones,
    ) {}

    /**
     * @param  ?array<string, mixed>  $zone
     * @param  ?array<string, mixed>  $passage
     * @param  Collection<int, WorldResident>  $followers
     * @return array{regionId: int, position: array{x: float, y: float, z: float}, facing: float, landInZone: ?string, followers: array<int, array{position: array{x: float, y: float, z: float}}>}
     *
     * @throws ValidationException
     */
    public function handle(WorldSession $session, Region $region, ?array $zone, ?array $passage, Collection $followers): array
    {
        $this->resolveResidentRegion->ensureWithPlayer($session, $followers);

        $arrival = $zone !== null ? $region->regionLayout()->zoneMiddle($zone) : $passage['arrival'];
        $facing = $zone !== null ? 0.0 : (float) $passage['facing'];
        $from = $session->position;
        $regionChanged = $session->region_id !== $region->id;

        $placements = DB::transaction(function () use ($session, $region, $arrival, $facing, $followers): array {
            $session->update(['region_id' => $region->id, 'position' => $arrival, 'arrival_facing' => $facing]);

            return $this->placeResident->besidePlayer($session, $followers, $region->id, $arrival, $facing);
        });

        if ($regionChanged) {
            PlayerEnteredRegion::dispatch($session->id, $region->id);
        }
        $this->announceZones->handle($session->id, $region, $regionChanged ? null : $from, $arrival);

        return ['regionId' => $region->id, 'position' => $arrival, 'facing' => $facing, 'landInZone' => $zone['id'] ?? null, 'followers' => $placements];
    }
}
