<?php

namespace App\Http\Controllers\Api\World\Creator;

use App\Actions\World\Residents\PlaceResident;
use App\Http\Controllers\Controller;
use App\Models\Assistants\Sentiment;
use App\Models\World\Residents\WorldResident;
use App\Models\World\Sessions\WorldSession;
use App\Models\World\World;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Validation\ValidationException;

/**
 * Puts residents where the creator wants them, holds them still and sets how
 * they feel about the player.
 */
class CreatorResidentController extends Controller
{
    public function summon(Request $request, World $world, WorldSession $session, WorldResident $resident, PlaceResident $placeResident): Response
    {
        $validated = $request->validate([
            'position' => ['required', 'array:x,y,z'],
            'position.*' => ['required', 'numeric'],
            'facing' => ['required', 'numeric'],
        ]);

        $session->pauseConversationsOf($resident);
        $placeResident->handle($session, $resident, $session->region_id, $validated['position'], (float) $validated['facing']);

        return response()->noContent();
    }

    public function send(Request $request, World $world, WorldSession $session, WorldResident $resident, PlaceResident $placeResident): JsonResponse
    {
        $validated = $request->validate([
            'regionId' => ['required', 'integer'],
            'zoneId' => ['required', 'string', 'max:100'],
            'position' => ['nullable', 'array:x,y,z'],
            'position.*' => ['required', 'numeric'],
        ]);
        $region = $world->regions()->findOrFail($validated['regionId']);
        $layout = $region->regionLayout();
        $zone = $layout->zone($validated['zoneId']) ?? abort(404);
        $position = $validated['position'] ?? $layout->zoneMiddle($zone);

        $session->pauseConversationsOf($resident);
        $placeResident->handle($session, $resident, $region->id, $position, 0.0);

        return response()->json(['regionId' => $region->id, 'position' => $position]);
    }

    public function destroyState(World $world, WorldSession $session, WorldResident $resident): Response
    {
        $session->pauseConversationsOf($resident);
        $session->residentStates()->where('world_resident_id', $resident->id)->delete();

        return response()->noContent();
    }

    public function updateFrozen(Request $request, World $world, WorldSession $session, WorldResident $resident): Response
    {
        $frozen = $request->validate(['frozen' => ['required', 'boolean']])['frozen'];

        $ids = array_values(array_diff($session->frozen_resident_ids ?? [], [$resident->id]));
        $session->update(['frozen_resident_ids' => $frozen ? [...$ids, $resident->id] : $ids]);

        return response()->noContent();
    }

    public function updateSentiments(Request $request, World $world, WorldSession $session, WorldResident $resident): JsonResponse
    {
        $validated = $request->validate([
            'values' => ['required', 'array', 'min:1'],
            'values.*' => ['required', 'integer', 'between:-'.Sentiment::LIMIT.','.Sentiment::LIMIT],
        ]);
        $unknown = array_diff(array_keys($validated['values']), $world->sentimentNames());
        if ($unknown !== []) {
            throw ValidationException::withMessages(['values' => 'This world has no sentiment called "'.reset($unknown).'".']);
        }

        $sentiment = Sentiment::inSession($session, $resident);
        $scores = $sentiment->scores();
        $sentiment->adjust(collect($validated['values'])->map(fn (int $value, string $name) => $value - $scores[$name])->all());

        return response()->json(['sentiments' => $sentiment->scores()]);
    }
}
