<?php

namespace App\Http\Controllers\Api\World\Activities;

use App\Http\Controllers\Controller;
use App\Http\Requests\World\Activities\UpdateActivityTermsRequest;
use App\Http\Resources\World\ActivityTermsResource;
use App\Models\World\Regions\Region;
use App\Models\World\World;
use Illuminate\Http\JsonResponse;

class ActivityTermsController extends Controller
{
    public function index(World $world, Region $region): JsonResponse
    {
        return response()->json(ActivityTermsResource::collection($region->activityTerms()->get()));
    }

    public function update(UpdateActivityTermsRequest $request, World $world, Region $region, string $object, string $activity): JsonResponse
    {
        $terms = $region->activityTerms()->updateOrCreate(['object_id' => $object, 'activity_id' => $activity], $request->attributesForTerms());

        return response()->json((new ActivityTermsResource($terms))->resolve());
    }

    public function destroy(World $world, Region $region, string $object, string $activity): JsonResponse
    {
        $region->activityTerms()->where('object_id', $object)->where('activity_id', $activity)->delete();

        return response()->json(status: 204);
    }
}
