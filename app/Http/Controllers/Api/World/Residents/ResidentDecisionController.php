<?php

namespace App\Http\Controllers\Api\World\Residents;

use App\Actions\World\Residents\MakeResidentDecision;
use App\Enums\World\WorldResidentBehavior;
use App\Http\Controllers\Controller;
use App\Http\Requests\World\StoreResidentDecisionRequest;
use App\Models\World\Residents\ResidentActivity;
use App\Traits\ResolvesWorldUser;
use Illuminate\Http\JsonResponse;

class ResidentDecisionController extends Controller
{
    use ResolvesWorldUser;

    private const DECISION_FLOOR_SECONDS = 8;

    public function store(
        StoreResidentDecisionRequest $request,
        int $world,
        int $session,
        int $resident,
        MakeResidentDecision $makeResidentDecision,
    ): JsonResponse {
        $worldUser = $this->resolveWorldUser($request, $world);
        $worldSession = $worldUser->sessions()->findOrFail($session);
        $worldResident = $worldUser->world->residents()->with('assistant')->findOrFail($resident);
        $validated = $request->validated();

        if ($worldSession->isFrozen($worldResident)) {
            return response()->json(['message' => 'This resident is frozen.'], 409);
        }

        if ($worldResident->behavior !== WorldResidentBehavior::Autonomous) {
            return response()->json(['message' => 'Only autonomous residents decide what to do on their own.'], 422);
        }

        $activities = ResidentActivity::where('world_session_id', $worldSession->id)->where('world_resident_id', $worldResident->id);

        if (isset($validated['previous'])) {
            (clone $activities)->whereNull('outcome')->find($validated['previous']['activityId'])?->update([
                'outcome' => $validated['previous']['outcome'],
                'outcome_reason' => $validated['previous']['reason'] ?? null,
                'finished_at' => now(),
            ]);
        }

        $lastDecision = (clone $activities)->where('source', 'idle')->latest('created_at')->first();
        if ($lastDecision !== null && $lastDecision->created_at->gt(now()->subSeconds(self::DECISION_FLOOR_SECONDS))) {
            return response()->json(['message' => 'She decided something moments ago.'], 429);
        }

        return response()->json($makeResidentDecision->handle($request->user(), $worldSession, $worldResident, $validated), 201);
    }
}
