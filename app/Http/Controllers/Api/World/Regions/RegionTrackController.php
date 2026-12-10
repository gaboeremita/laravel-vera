<?php

namespace App\Http\Controllers\Api\World\Regions;

use App\Actions\StoreUploadedFile;
use App\Http\Controllers\Controller;
use App\Models\World\Regions\Region;
use App\Models\World\World;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

class RegionTrackController extends Controller
{
    public function __construct(private readonly StoreUploadedFile $storeUploadedFile) {}

    public function store(Request $request, World $world, Region $region): JsonResponse
    {
        Gate::authorize('update', $world);
        $request->validate(['track' => ['required', 'file', 'mimes:mp3,wav', 'max:20480']]);

        $track = $this->storeUploadedFile->handle($region->track(), $request->file('track'), "regions/{$region->id}/track");

        return response()->json(['trackUrl' => $track->url], 201);
    }

    public function destroy(World $world, Region $region): JsonResponse
    {
        Gate::authorize('update', $world);

        if ($region->track === null) {
            return response()->json(['message' => 'Track not found.'], 404);
        }

        $this->storeUploadedFile->delete($region->track);

        return response()->json(['message' => 'Track deleted.']);
    }
}
