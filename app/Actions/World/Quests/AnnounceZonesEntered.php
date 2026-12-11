<?php

namespace App\Actions\World\Quests;

use App\Events\World\Quests\PlayerEnteredZone;
use App\Models\World\Regions\Region;

/**
 * Tells quests which zones the player just entered: every zone around the
 * new position that wasn't around the old one, so entering a room inside a
 * building enters the building too.
 */
class AnnounceZonesEntered
{
    /**
     * @param  ?array{x: float, y: float, z: float}  $from  null when the player just arrived in the region
     * @param  array{x: float, y: float, z: float}  $to
     */
    public function handle(int $sessionId, Region $region, ?array $from, array $to): void
    {
        $layout = $region->regionLayout();
        $before = array_column($layout->locate($from)['zoneChain'], 'id');

        foreach ($layout->locate($to)['zoneChain'] as $zone) {
            if (! in_array($zone['id'], $before, true)) {
                PlayerEnteredZone::dispatch($sessionId, $region->id, $zone['id']);
            }
        }
    }
}
