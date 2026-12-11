<?php

namespace App\Http\Controllers\Api\World\Creator;

use App\Actions\World\Creator\UseActivityAsCreator;
use App\Actions\World\Inventory\ResolveInventory;
use App\Events\World\Quests\PlayerUsedActivity;
use App\Http\Controllers\Controller;
use App\Http\Resources\World\ActivityOutcomeResource;
use App\Models\World\Sessions\WorldSession;
use App\Models\World\World;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CreatorObjectController extends Controller
{
    public function updatePassable(Request $request, World $world, WorldSession $session): JsonResponse
    {
        $validated = $request->validate(['regionId' => ['required', 'integer'], 'objectId' => ['required', 'string', 'max:100'], 'passable' => ['required', 'boolean']]);
        $region = $world->regions()->findOrFail($validated['regionId']);
        abort_if($region->regionLayout()->object($validated['objectId']) === null, 404);

        $state = $session->objectStates()->firstOrNew(['region_id' => $region->id, 'object_id' => $validated['objectId']], ['state' => []]);
        $state->state = [...($state->state ?? []), 'passable' => $validated['passable']];
        $state->save();

        return response()->json(['objectState' => ['regionId' => $region->id, 'objectId' => $validated['objectId'], 'state' => $state->state]]);
    }

    public function storeActivityUse(Request $request, World $world, WorldSession $session, ResolveInventory $resolveInventory, UseActivityAsCreator $useActivityAsCreator): ActivityOutcomeResource
    {
        $validated = $request->validate([
            'regionId' => ['required', 'integer'],
            'objectId' => ['required', 'string', 'max:100'],
            'activityId' => ['required', 'string', 'max:100'],
            'response' => ['sometimes', 'integer', 'min:0'],
        ]);
        $region = $world->regions()->findOrFail($validated['regionId']);
        abort_unless(array_key_exists($validated['activityId'], $region->regionLayout()->objectActivities($validated['objectId'])), 404);

        $player = $resolveInventory->forPlayer($session);
        $before = $player->summary();
        $outcome = $useActivityAsCreator->handle($session, $region, $validated['objectId'], $validated['activityId'], $validated['response'] ?? 0, $player);
        $changes = $player->changesSince($before);

        PlayerUsedActivity::dispatch($session->id, $region->id, $validated['objectId'], $validated['activityId']);

        return new ActivityOutcomeResource([...$outcome, ...$changes]);
    }
}
