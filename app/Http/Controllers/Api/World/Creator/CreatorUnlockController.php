<?php

namespace App\Http\Controllers\Api\World\Creator;

use App\Http\Controllers\Controller;
use App\Models\World\Sessions\WorldSession;
use App\Models\World\World;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Hash;

class CreatorUnlockController extends Controller
{
    public function store(Request $request, World $world, WorldSession $session): Response
    {
        $validated = $request->validate(['password' => ['required', 'string']]);

        $hash = $world->creator_password;
        abort_if($hash === null, 422, 'Set a creator password for this world first.');
        abort_unless(Hash::check($validated['password'], $hash), 422, 'That password is wrong.');

        if ($session->creator_mode_at === null) {
            $session->update(['creator_mode_at' => now()]);
        }

        return response()->noContent();
    }
}
