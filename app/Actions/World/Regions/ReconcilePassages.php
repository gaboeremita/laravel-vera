<?php

namespace App\Actions\World\Regions;

use App\Models\World\Activities\ActivityTerms;
use App\Models\World\Inventory\Inventory;
use App\Models\World\Inventory\StartingInventory;
use App\Models\World\Regions\Region;
use App\Models\World\Sessions\WorldSessionObject;

class ReconcilePassages
{
    public function __construct(private readonly LinkPassages $linkPassages) {}

    /**
     * Drops the links and the world's spawn point that refer to passages the
     * region's layout no longer has, and what was configured on objects it no longer has.
     *
     * @return array<int, string> the ids of passages whose link was removed
     */
    public function handle(Region $region): array
    {
        $passageIds = array_column($region->regionLayout()->passages, 'id');
        $removed = $region->passageLinks()->whereNotIn('passage_id', $passageIds)->pluck('passage_id')->all();

        foreach ($removed as $passageId) {
            $this->linkPassages->unlink($region, $passageId);
        }

        $world = $region->world;
        if ($world->spawn_region_id === $region->id && ! in_array($world->spawn_passage_id, $passageIds, true)) {
            $world->update(['spawn_region_id' => null, 'spawn_passage_id' => null]);
        }

        $this->dropVanishedObjects($region);

        return $removed;
    }

    /**
     * Drops the starting inventories, session inventories, session states and
     * activity terms of objects, or activities of an object, the layout no
     * longer has.
     */
    private function dropVanishedObjects(Region $region): void
    {
        $layout = $region->regionLayout();
        $objectIds = array_column($layout->objects, 'id');

        StartingInventory::where('region_id', $region->id)->whereNotIn('object_id', $objectIds)->delete();
        Inventory::where('region_id', $region->id)->whereNotIn('object_id', $objectIds)->delete();
        WorldSessionObject::where('region_id', $region->id)->whereNotIn('object_id', $objectIds)->delete();
        $region->activityTerms()->get()
            ->reject(fn (ActivityTerms $terms) => array_key_exists($terms->activity_id, $layout->objectActivities($terms->object_id)))
            ->each->delete();
    }
}
