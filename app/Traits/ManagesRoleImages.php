<?php

namespace App\Traits;

use App\Actions\StoreUploadedFile;
use App\Models\World\Inventory\Item;
use App\Models\World\Regions\Region;
use App\Models\World\World;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

trait ManagesRoleImages
{
    public function __construct(private readonly StoreUploadedFile $storeUploadedFile) {}

    private function storeRoleImage(Request $request, World|Region|Item $owner, string $role, string $directory): JsonResponse
    {
        $request->validate(['image' => ['required', 'file', 'image', 'max:10480']]);

        $relation = $role === 'card' ? $owner->cardImage() : $owner->portraitImage();
        $image = $this->storeUploadedFile->handle($relation, $request->file('image'), "{$directory}/{$role}", ['role' => $role]);

        return response()->json(['image_url' => $image->url], 201);
    }

    private function destroyRoleImage(World|Region|Item $owner, string $role): JsonResponse
    {
        $image = $role === 'card' ? $owner->cardImage : $owner->portraitImage;

        if ($image === null) {
            return response()->json(['message' => ucfirst($role).' image not found.'], 404);
        }

        $this->storeUploadedFile->delete($image);

        return response()->json(['message' => ucfirst($role).' image deleted.']);
    }
}
