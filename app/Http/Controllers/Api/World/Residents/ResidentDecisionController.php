<?php

namespace App\Http\Controllers\Api\World\Residents;

use App\Actions\World\Residents\MakeResidentDecision;
use App\Enums\World\WorldResidentBehavior;
use App\Http\Controllers\Controller;
use App\Http\Requests\World\Residents\StoreResidentDecisionRequest;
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

        abort_if($session->isFrozen($resident), 409, 'This resident is frozen.');

        abort_if($resident->behavior !== WorldResidentBehavior::Autonomous, 422, 'Only autonomous residents decide what to do on their own.');

        $activities = $session->residentActivities()->where('world_resident_id', $resident->id);

        if (isset($validated['previous'])) {
            (clone $activities)->whereNull('outcome')->find($validated['previous']['activityId'])?->update([
                'outcome' => $validated['previous']['outcome'],
                'outcome_reason' => $validated['previous']['reason'] ?? null,
                'finished_at' => now(),
            ]);
        }

        $lastDecision = (clone $activities)->where('source', 'idle')->latest('created_at')->first();
        abort_if($lastDecision !== null && $lastDecision->created_at->gt(now()->subSeconds(self::DECISION_FLOOR_SECONDS)), 429, 'They decided something moments ago.');

        return response()->json($makeResidentDecision->handle($session, $resident, $validated), 201);
    }
}
