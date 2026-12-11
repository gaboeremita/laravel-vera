<?php

namespace App\Http\Controllers\Api\World\Activities;

use App\Actions\World\Activities\UseActivity;
use App\Actions\World\Inventory\ResolveInventory;
use App\Events\World\Quests\PlayerUsedActivity;
use App\Http\Controllers\Controller;
use App\Http\Resources\World\ActivityOutcomeResource;
use App\Models\World\Sessions\WorldSession;
use App\Models\World\World;
use Illuminate\Http\Request;

class ActivityUseController extends Controller
{
    public function store(Request $request, World $world, WorldSession $session, ResolveInventory $resolveInventory, UseActivity $useActivity): ActivityOutcomeResource
    {
        $validated = $request->validate([
            'regionId' => ['required', 'integer'],
            'objectId' => ['required', 'string'],
            'activityId' => ['required', 'string'],
            'attempt' => ['nullable', 'string', 'max:500'],
        ]);
        $region = $world->regions()->findOrFail($validated['regionId']);
        abort_unless(array_key_exists($validated['activityId'], $region->regionLayout()->objectActivities($validated['objectId'])), 404);

        $player = $resolveInventory->forPlayer($session);
        $before = $player->summary();
        $outcome = $useActivity->handle($session, $region, $validated['objectId'], $validated['activityId'], $player, $validated['attempt'] ?? null);
        $changes = $player->changesSince($before);

        if ($outcome['allowed']) {
            PlayerUsedActivity::dispatch($session->id, $region->id, $validated['objectId'], $validated['activityId']);
        }

        return new ActivityOutcomeResource([...$outcome, ...$changes]);
    }
}
