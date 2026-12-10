<?php

namespace App\Traits;

use App\Actions\StoreUploadedFile;
use App\Models\Media\Image;
use Illuminate\Database\Eloquent\Relations\MorphOne;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Uploads and deletes the one image a relation holds, such as a world's card
 * image.
 */
trait ManagesImages
{
    public function __construct(private readonly StoreUploadedFile $storeUploadedFile) {}

    /**
     * @param  array<string, mixed>  $attributes  added to the record of the image
     */
    private function storeImage(Request $request, MorphOne $relation, string $directory, array $attributes = []): JsonResponse
    {
        $request->validate(['image' => ['required', 'file', 'image', 'max:10480']]);

        $image = $this->storeUploadedFile->handle($relation, $request->file('image'), $directory, $attributes);

        return response()->json(['image_url' => $image->url], 201);
    }

    private function destroyImage(?Image $image, string $name): JsonResponse
    {
        abort_if($image === null, 404, "{$name} not found.");

        $this->storeUploadedFile->delete($image);

        return response()->json(['message' => "{$name} deleted."]);
    }
}
