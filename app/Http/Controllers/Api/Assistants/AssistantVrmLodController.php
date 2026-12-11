<?php

namespace App\Http\Controllers\Api\Assistants;

use App\Actions\StoreUploadedFile;
use App\Http\Controllers\Controller;
use App\Models\Assistants\AssistantUser;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AssistantVrmLodController extends Controller
{
    public function store(Request $request, AssistantUser $assistantUser, StoreUploadedFile $storeUploadedFile): JsonResponse
    {
        $assistant = $assistantUser->assistant;
        $vrm = $assistant->vrm;
        abort_if($vrm === null, 422, 'Upload the full VRM model before its low-detail version.');

        $request->validate([
            'vrm' => ['required', 'file', 'extensions:'.$assistant->body->modelExtension(), 'max:51200'],
        ]);

        $file = $request->file('vrm');
        $storeUploadedFile->saving($file, "vrm/{$assistant->id}", fn (string $path) => $vrm->update(['lod_path' => $path, 'lod_size' => $file->getSize()]), $vrm->disk, $vrm->lod_path);

        return response()->json(['vrm_lod_url' => $vrm->lod_url], 201);
    }

    public function destroy(AssistantUser $assistantUser): JsonResponse
    {
        $vrm = $assistantUser->assistant->vrm;
        abort_if($vrm?->lod_path === null, 404, 'No low-detail VRM file found.');

        $vrm->forgetLod();

        return response()->json(['message' => 'Low-detail VRM file deleted']);
    }
}
