<?php

namespace App\Http\Controllers\Api\World\Creator;

use App\Actions\World\Creator\SetFactKnown;
use App\Http\Controllers\Controller;
use App\Models\World\Facts\Fact;
use App\Models\World\Sessions\WorldSession;
use App\Models\World\World;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CreatorFactController extends Controller
{
    public function update(Request $request, World $world, WorldSession $session, Fact $fact, SetFactKnown $setFactKnown): JsonResponse
    {
        $known = $request->validate(['known' => ['required', 'boolean']])['known'];

        return response()->json(['learnedFact' => $setFactKnown->handle($session, $fact, $known)?->toPayload()]);
    }
}
