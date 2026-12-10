<?php

namespace App\Http\Controllers\Api\Assistants;

use App\Actions\StoreUploadedFile;
use App\Actions\SyncBodyClipPoses;
use App\Http\Controllers\Controller;
use App\Models\Assistants\AssistantUser;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AssistantVrmController extends Controller
{
    public function __construct(private readonly StoreUploadedFile $storeUploadedFile) {}

    public function store(Request $request, AssistantUser $assistantUser, SyncBodyClipPoses $syncBodyClipPoses): JsonResponse
    {
        $assistant = $assistantUser->assistant;
        $request->validate([
            'vrm' => ['required', 'file', 'extensions:'.$assistant->body->modelExtension(), 'max:51200'],
        ]);

        $file = $request->file('vrm');
        $clipNames = $assistant->body->carriesClips() ? SyncBodyClipPoses::uploadedClipNames($file) : null;
        $vrm = $this->storeUploadedFile->handle($assistant->vrm(), $file, "vrm/{$assistant->id}", ['mime_type' => 'application/octet-stream']);
        $vrm->forgetLod();

        if ($clipNames !== null) {
            $syncBodyClipPoses->handle($assistant, $clipNames);
        }

        return response()->json(['vrm_url' => $vrm->url], 201);
    }

    public function destroy(AssistantUser $assistantUser): JsonResponse
    {
        $vrm = $assistantUser->assistant->vrm;

        if ($vrm === null) {
            return response()->json(['message' => 'No VRM file found.'], 404);
        }

        $vrm->forgetLod();
        $this->storeUploadedFile->delete($vrm);

        return response()->json(['message' => 'VRM file deleted']);
    }
}
