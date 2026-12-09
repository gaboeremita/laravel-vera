<?php

namespace App\Http\Controllers\Api\World\Regions;

use App\Actions\World\Regions\LinkPassages;
use App\Http\Controllers\Controller;
use App\Http\Requests\World\UpdatePassageLinkRequest;
use App\Http\Resources\World\RegionResource;
use App\Models\World\Regions\Region;
use App\Models\World\World;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Gate;

class PassageLinkController extends Controller
{
    public function update(UpdatePassageLinkRequest $request, World $world, Region $region, string $passage, LinkPassages $linkPassages): JsonResponse
    {
        Gate::authorize('update', $world);
        $target = Region::findOrFail($request->integer('targetRegionId'));

        $linkPassages->link($region, $passage, $target, $request->validated('targetPassageId'));

        return response()->json([
            'regions' => collect([$region, $target])
                ->map(fn (Region $linked) => (new RegionResource($linked->fresh(['passageLinks.targetRegion'])))->resolve()),
        ]);
    }

    public function destroy(World $world, Region $region, string $passage, LinkPassages $linkPassages): JsonResponse
    {
        Gate::authorize('update', $world);

        $linkPassages->unlink($region, $passage);

        return response()->json(status: 204);
    }
}
