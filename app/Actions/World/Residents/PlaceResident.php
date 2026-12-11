<?php

namespace App\Actions\World\Residents;

use App\Enums\Posture;
use App\Models\World\Residents\WorldResident;
use App\Models\World\Sessions\WorldSession;
use Illuminate\Support\Collection;

class PlaceResident
{
    private const FOLLOWER_SPACING = 0.8;

    /**
     * Stands the resident at a position of the session, out of whatever they were doing.
     *
     * @param  array{x: float, y: float, z: float}  $position
     */
    public function handle(WorldSession $session, WorldResident $resident, int $regionId, array $position, float $facing): void
    {
        $session->residentStates()->updateOrCreate(
            ['world_resident_id' => $resident->id],
            ['region_id' => $regionId, 'position' => $position, 'rotation' => ['y' => $facing], 'spot_id' => null, 'activity_id' => null, 'posture' => Posture::Standing->value, 'exit_position' => null],
        );
    }

    /**
     * Stands the player's followers to either side of where the player arrives,
     * one step further out each.
     *
     * @param  Collection<int, WorldResident>  $followers
     * @param  array{x: float, y: float, z: float}  $arrival
     * @return array<int, array{position: array{x: float, y: float, z: float}}> by resident id
     */
    public function besidePlayer(WorldSession $session, Collection $followers, int $regionId, array $arrival, float $facing): array
    {
        $placements = [];
        foreach ($followers->values() as $index => $follower) {
            $side = ($index % 2 === 0 ? 1 : -1) * self::FOLLOWER_SPACING * (intdiv($index, 2) + 1);
            $position = [
                'x' => round($arrival['x'] + cos($facing) * $side, 6),
                'y' => $arrival['y'],
                'z' => round($arrival['z'] - sin($facing) * $side, 6),
            ];
            $this->handle($session, $follower, $regionId, $position, $facing);
            $placements[$follower->id] = ['position' => $position];
        }

        return $placements;
    }
}
