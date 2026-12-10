<?php

namespace App\Http\Controllers\Api\Assistants;

use App\Actions\StoreUploadedFile;
use App\Http\Controllers\Controller;
use App\Models\Assistants\AssistantUser;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AssistantImageController extends Controller
{
    public function __construct(private readonly StoreUploadedFile $storeUploadedFile) {}

    public function store(Request $request, AssistantUser $assistantUser): JsonResponse
    {
        $request->validate(['image' => ['required', 'file', 'image', 'max:10480']]);

        $image = $this->storeUploadedFile->handle($assistantUser->assistant->cardImage(), $request->file('image'), "card/{$assistantUser->assistant_id}");

        return response()->json(['image_url' => $image->url], 201);
    }

    public function destroy(AssistantUser $assistantUser): JsonResponse
    {
        $image = $assistantUser->assistant->cardImage;

        if ($image === null) {
            return response()->json(['message' => 'No card image found.'], 404);
        }

        $this->storeUploadedFile->delete($image);

        return response()->json(['message' => 'Card image deleted.']);
    }
}
