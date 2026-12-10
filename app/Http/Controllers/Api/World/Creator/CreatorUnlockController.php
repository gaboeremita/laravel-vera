<?php

namespace App\Http\Controllers\Api\World\Creator;

use App\Http\Controllers\Controller;
use App\Models\World\Sessions\WorldSession;
use App\Models\World\World;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Hash;

class CreatorUnlockController extends Controller
{
    public function store(Request $request, World $world, WorldSession $session): Response|JsonResponse
    {
        $validated = $request->validate(['password' => ['required', 'string']]);

        $hash = $world->creator_password;
        if ($hash === null) {
            return response()->json(['message' => 'Set a creator password for this world first.'], 422);
        }
        if (! Hash::check($validated['password'], $hash)) {
            return response()->json(['message' => 'That password is wrong.'], 422);
        }

        if ($session->creator_mode_at === null) {
            $session->update(['creator_mode_at' => now()]);
        }

        return response()->noContent();
    }
}
