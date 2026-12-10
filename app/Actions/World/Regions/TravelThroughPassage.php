<?php

namespace App\Actions\World\Regions;

use App\Actions\World\Quests\AnnounceZonesEntered;
use App\Actions\World\Residents\PlaceResident;
use App\Actions\World\Residents\ResolveResidentRegion;
use App\Events\World\Quests\PlayerEnteredRegion;
use App\Models\World\Regions\PassageLink;
use App\Models\World\Residents\WorldResident;
use App\Models\World\Sessions\WorldSession;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class TravelThroughPassage
{
    public function __construct(
        private readonly ResolveResidentRegion $resolveResidentRegion,
        private readonly PlaceResident $placeResident,
        private readonly AnnounceZonesEntered $announceZones,
    ) {}

    /**
     * Moves the session, and the residents following the player, to the
     * passage linked to the one the player walked into.
     *
     * @param  Collection<int, WorldResident>  $followers
     * @return array{regionId: int, position: array{x: float, y: float, z: float}, facing: float, followers: array<int, array{position: array{x: float, y: float, z: float}}>}
     *
     * @throws ValidationException
     */
    public function handle(WorldSession $session, int $regionId, string $passageId, Collection $followers): array
    {
        if ($session->region_id !== $regionId) {
            throw ValidationException::withMessages(['regionId' => 'The session is not in this region.']);
        }

        $link = PassageLink::with('targetRegion')->where('region_id', $regionId)->where('passage_id', $passageId)->first()
            ?? throw ValidationException::withMessages(['passageId' => 'This passage does not lead anywhere.']);
        $arrival = $link->targetRegion->regionLayout()->passage($link->target_passage_id)
            ?? throw ValidationException::withMessages(['passageId' => 'The passage this one leads to no longer exists.']);

        $this->resolveResidentRegion->ensureWithPlayer($session, $followers);

        $placements = DB::transaction(function () use ($session, $link, $arrival, $followers): array {
            $session->update(['region_id' => $link->target_region_id, 'position' => $arrival['arrival']]);

            return $this->placeResident->besidePlayer($session, $followers, $link->target_region_id, $arrival['arrival'], $arrival['facing']);
        });

        PlayerEnteredRegion::dispatch($session->id, $link->target_region_id);
        $this->announceZones->handle($session->id, $link->targetRegion, null, $arrival['arrival']);

        return ['regionId' => $link->target_region_id, 'position' => $arrival['arrival'], 'facing' => $arrival['facing'], 'followers' => $placements];
    }
}
