<?php

namespace App\Http\Controllers\Api\Assistants;

use App\Http\Controllers\Controller;
use App\Models\Assistants\AssistantUser;
use App\Traits\ManagesImages;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AssistantImageController extends Controller
{
    use ManagesImages;

    public function store(Request $request, AssistantUser $assistantUser): JsonResponse
    {
        return $this->storeImage($request, $assistantUser->assistant->cardImage(), "card/{$assistantUser->assistant_id}");
    }

    public function destroy(AssistantUser $assistantUser): JsonResponse
    {
        return $this->destroyImage($assistantUser->assistant->cardImage, 'Card image');
    }
}
