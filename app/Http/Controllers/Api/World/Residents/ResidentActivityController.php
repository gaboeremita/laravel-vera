<?php

namespace App\Http\Controllers\Api\World\Residents;

use App\Actions\World\Residents\RecordResidentActivity;
use App\Actions\World\Residents\ResolveResidentRegion;
use App\Http\Controllers\Controller;
use App\Models\World\Residents\WorldResident;
use App\Models\World\Sessions\WorldSession;
use App\Models\World\World;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Validation\Rule;

class ResidentActivityController extends Controller
{
    public const VERBS = ['go_to', 'use', 'zone', 'follow', 'stop', 'stay', 'pose', 'plan', 'do', 'swim_to_edge', 'wander'];

    public const OUTCOMES = ['completed', 'failed', 'interrupted'];

    public function store(Request $request, World $world, WorldSession $session, WorldResident $resident, ResolveResidentRegion $resolveResidentRegion, RecordResidentActivity $recordResidentActivity): JsonResponse
    {
        $validated = $request->validate([
            'verb' => ['required', Rule::in(self::VERBS)],
            'target' => ['nullable', 'string', 'max:255'],
            'activity' => ['nullable', 'string', 'max:100'],
            'reason' => ['nullable', 'string', 'max:500'],
            'narration' => ['nullable', 'string', 'max:4000'],
            'source' => ['sometimes', Rule::in(['requested', 'idle'])],
            'position' => ['nullable', 'array:x,y,z'],
            'position.x' => ['required_with:position', 'numeric'],
            'position.y' => ['required_with:position', 'numeric'],
            'position.z' => ['required_with:position', 'numeric'],
        ]);

        $region = $resolveResidentRegion->inCurrentRegion($session, $resident);

        $activity = $recordResidentActivity->handle($session, $resident, $region, [
            'source' => $validated['source'] ?? 'requested',
            'verb' => $validated['verb'],
            'target' => $validated['target'] ?? null,
            'activity' => $validated['activity'] ?? null,
            'reason' => $validated['reason'] ?? null,
            'narration' => $validated['narration'] ?? null,
            'zone_id' => $region->regionLayout()->zoneAt($validated['position'] ?? null)['id'] ?? null,
        ]);

        return response()->json(['id' => $activity->id], 201);
    }

    public function update(Request $request, World $world, WorldSession $session, WorldResident $resident, int $activity): Response|JsonResponse
    {
        $residentActivity = $session->residentActivities()->where('world_resident_id', $resident->id)->findOrFail($activity);

        $validated = $request->validate([
            'outcome' => ['required', Rule::in(self::OUTCOMES)],
            'reason' => ['nullable', 'string', 'max:500'],
        ]);

        if ($residentActivity->outcome !== null) {
            return response()->json(['message' => 'This activity already has an outcome.'], 422);
        }

        $residentActivity->update([
            'outcome' => $validated['outcome'],
            'outcome_reason' => $validated['reason'] ?? null,
            'finished_at' => now(),
        ]);

        return response()->noContent();
    }
}
