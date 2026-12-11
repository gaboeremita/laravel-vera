<?php

namespace App\Http\Controllers\Api\World\Creator;

use App\Actions\World\Creator\TravelAsCreator;
use App\Http\Controllers\Controller;
use App\Models\World\Sessions\WorldSession;
use App\Models\World\World;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

class CreatorTravelController extends Controller
{
    public function store(Request $request, World $world, WorldSession $session, TravelAsCreator $travelAsCreator): JsonResponse
    {
        $validated = $request->validate([
            'regionId' => ['required_without:spawn', 'integer'],
            'zoneId' => ['nullable', 'string', 'max:100'],
            'passageId' => ['nullable', 'string', 'max:100'],
            'spawn' => ['sometimes', 'boolean'],
            'followerIds' => ['sometimes', 'array', 'max:20'],
            'followerIds.*' => ['integer', 'distinct'],
        ]);

        if ($request->boolean('spawn')) {
            $region = $world->spawnRegion ?? abort(404);
            $passage = $world->spawnPassage() ?? abort(404);
            $zone = null;
        } else {
            $region = $world->regions()->findOrFail($validated['regionId']);
            if (filled($validated['zoneId'] ?? null) === filled($validated['passageId'] ?? null)) {
                throw ValidationException::withMessages(['zoneId' => 'Name a zone or a passage.']);
            }
            $zone = filled($validated['zoneId'] ?? null) ? ($region->regionLayout()->zone($validated['zoneId']) ?? abort(404)) : null;
            $passage = filled($validated['passageId'] ?? null) ? ($region->regionLayout()->passage($validated['passageId']) ?? abort(404)) : null;
        }

        $followers = $world->residents()->with('assistant')->findOrFail($validated['followerIds'] ?? []);

        return response()->json($travelAsCreator->handle($session, $region, $zone, $passage, $followers));
    }
}
