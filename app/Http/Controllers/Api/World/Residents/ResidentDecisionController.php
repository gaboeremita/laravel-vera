<?php

namespace App\Http\Controllers\Api\World\Residents;

use App\Actions\World\Residents\MakeResidentDecision;
use App\Enums\World\WorldResidentBehavior;
use App\Http\Controllers\Controller;
use App\Http\Requests\World\StoreResidentDecisionRequest;
use App\Models\World\Residents\WorldResident;
use App\Models\World\Sessions\WorldSession;
use App\Models\World\World;
use Illuminate\Http\JsonResponse;

class ResidentDecisionController extends Controller
{
    private const DECISION_FLOOR_SECONDS = 8;

    public function store(
        StoreResidentDecisionRequest $request,
        World $world,
        WorldSession $session,
        WorldResident $resident,
        MakeResidentDecision $makeResidentDecision,
    ): JsonResponse {
        $validated = $request->validated();

        if ($session->isFrozen($resident)) {
            return response()->json(['message' => 'This resident is frozen.'], 409);
        }

        if ($resident->behavior !== WorldResidentBehavior::Autonomous) {
            return response()->json(['message' => 'Only autonomous residents decide what to do on their own.'], 422);
        }

        $activities = $session->residentActivities()->where('world_resident_id', $resident->id);

        if (isset($validated['previous'])) {
            (clone $activities)->whereNull('outcome')->find($validated['previous']['activityId'])?->update([
                'outcome' => $validated['previous']['outcome'],
                'outcome_reason' => $validated['previous']['reason'] ?? null,
                'finished_at' => now(),
            ]);
        }

        $lastDecision = (clone $activities)->where('source', 'idle')->latest('created_at')->first();
        if ($lastDecision !== null && $lastDecision->created_at->gt(now()->subSeconds(self::DECISION_FLOOR_SECONDS))) {
            return response()->json(['message' => 'They decided something moments ago.'], 429);
        }

        return response()->json($makeResidentDecision->handle($session, $resident, $validated), 201);
    }
}
