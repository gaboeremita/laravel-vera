<?php

namespace App\Http\Controllers\Api\World\Residents;

use App\Http\Controllers\Controller;
use App\Http\Requests\World\Residents\StoreResidentObservationRequest;
use App\Models\Conversations\Conversation;
use App\Models\World\Residents\WorldResident;
use App\Models\World\Sessions\WorldSession;
use App\Models\World\World;
use Illuminate\Http\JsonResponse;

class ResidentObservationController extends Controller
{
    /**
     * Records, in the resident's own voice, something they saw the user do while nobody was talking to them.
     */
    public function store(StoreResidentObservationRequest $request, World $world, WorldSession $session, WorldResident $resident): JsonResponse
    {
        $message = Conversation::withResident($session, $resident)->messages()->create(['role' => 'assistant', 'content' => $request->validated('line'), 'expression' => $request->validated('expression')]);

        return response()->json(['messageId' => $message->id], 201);
    }
}
