<?php

namespace App\Http\Controllers\Api\World\Residents;

use App\Actions\World\Residents\ResolveResidentRegion;
use App\Actions\World\Sessions\LockSessionInRegion;
use App\Enums\Posture;
use App\Helpers\Points;
use App\Http\Controllers\Controller;
use App\Models\World\Residents\WorldResident;
use App\Models\World\Sessions\WorldSession;
use App\Models\World\World;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class ResidentStateController extends Controller
{
    public function update(Request $request, World $world, WorldSession $session, WorldResident $resident, ResolveResidentRegion $resolveResidentRegion, LockSessionInRegion $lockSessionInRegion): Response
    {
        $validated = $request->validate([
            'regionId' => ['required', 'integer'],
            ...Points::rules('position'),
            'rotation' => ['nullable', 'array:y'],
            'rotation.y' => ['required_with:rotation', 'numeric'],
            'spotId' => ['nullable', 'string', 'max:100'],
            'activityId' => ['nullable', 'string', 'max:100'],
            'posture' => ['sometimes', Rule::enum(Posture::class)],
            ...Points::rules('exitPosition', 'nullable'),
        ]);

        DB::transaction(function () use ($request, $session, $resident, $validated, $resolveResidentRegion, $lockSessionInRegion): void {
            $locked = $lockSessionInRegion->handle($session, $request->integer('regionId'));
            $region = $resolveResidentRegion->inCurrentRegion($locked, $resident);

            $locked->residentStates()->updateOrCreate(
                ['world_resident_id' => $resident->id],
                [
                    'region_id' => $region->id,
                    'position' => $validated['position'],
                    'rotation' => $validated['rotation'] ?? null,
                    'spot_id' => $validated['spotId'] ?? null,
                    'activity_id' => $validated['activityId'] ?? null,
                    'posture' => $validated['posture'] ?? Posture::Standing->value,
                    'exit_position' => $validated['exitPosition'] ?? null,
                ],
            );
        });

        return response()->noContent();
    }
}
