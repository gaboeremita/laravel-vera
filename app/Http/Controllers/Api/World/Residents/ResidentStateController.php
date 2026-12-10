<?php

namespace App\Http\Controllers\Api\World\Residents;

use App\Actions\World\Residents\ResolveResidentRegion;
use App\Enums\Posture;
use App\Http\Controllers\Controller;
use App\Models\World\Residents\WorldResident;
use App\Models\World\Sessions\WorldSession;
use App\Models\World\World;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Validation\Rule;

class ResidentStateController extends Controller
{
    public function update(Request $request, World $world, WorldSession $session, WorldResident $resident, ResolveResidentRegion $resolveResidentRegion): Response
    {
        $region = $resolveResidentRegion->inCurrentRegion($session, $resident);

        $validated = $request->validate([
            'position' => ['required', 'array:x,y,z'],
            'position.*' => ['required', 'numeric'],
            'rotation' => ['nullable', 'array:y'],
            'rotation.y' => ['required_with:rotation', 'numeric'],
            'spotId' => ['nullable', 'string', 'max:100'],
            'activityId' => ['nullable', 'string', 'max:100'],
            'posture' => ['sometimes', Rule::enum(Posture::class)],
            'exitPosition' => ['nullable', 'array:x,y,z'],
            'exitPosition.*' => ['required', 'numeric'],
        ]);

        $session->residentStates()->updateOrCreate(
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

        return response()->noContent();
    }
}
