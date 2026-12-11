<?php

namespace App\Http\Controllers\Api\World\Facts;

use App\Http\Controllers\Controller;
use App\Models\World\Facts\KnownFact;
use App\Models\World\Facts\RevealAttempt;
use App\Models\World\Sessions\WorldSession;
use App\Models\World\World;
use Illuminate\Http\JsonResponse;

class FactPlayController extends Controller
{
    /**
     * The facts the player knows in the session, newest first.
     */
    public function index(World $world, WorldSession $session): JsonResponse
    {
        return response()->json($session->knownFacts()->with('fact')->latest('id')->get()
            ->map(fn (KnownFact $known) => $known->toPayload()));
    }

    /**
     * Every attempt to make a fact known in the session, oldest first.
     */
    public function revealAttempts(World $world, WorldSession $session): JsonResponse
    {
        return response()->json($session->revealAttempts()->oldest('id')->get()
            ->map(fn (RevealAttempt $attempt) => [
                'id' => $attempt->id,
                'factTopic' => $attempt->fact_topic,
                'holderName' => $attempt->holder_name,
                'source' => $attempt->source->value,
                'reason' => $attempt->reason,
                'reviewed' => $attempt->reviewed,
                'approved' => $attempt->approved,
                'verdict' => $attempt->verdict,
                'createdAt' => $attempt->created_at->toIso8601String(),
            ]));
    }
}
