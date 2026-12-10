<?php

namespace App\Http\Controllers\Api\World\Creator;

use App\Actions\World\Creator\OpenConversationAsCreator;
use App\Actions\World\Creator\ReactToCreatorMove;
use App\Actions\World\Residents\ResolveResidentRegion;
use App\Enums\Posture;
use App\Http\Controllers\Controller;
use App\Models\World\Residents\WorldResident;
use App\Models\World\Sessions\WorldSession;
use App\Models\World\World;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/**
 * What residents say because of the creator: which of the player's
 * conversations with them the session continues, how they react to what was
 * done to them, and how they start talking with another resident.
 */
class CreatorConversationController extends Controller
{
    public function update(Request $request, World $world, WorldSession $session, WorldResident $resident): Response
    {
        $conversationId = $request->validate(['conversationId' => ['required', 'integer']])['conversationId'];
        $assistantUser = $session->assistantUserOf($resident);
        $chosen = $assistantUser->conversations()->whereNull('world_session_id')->findOrFail($conversationId);

        DB::transaction(function () use ($assistantUser, $session, $chosen): void {
            $assistantUser->conversations()->where('world_session_id', $session->id)->update(['world_session_id' => null]);
            $chosen->update(['world_session_id' => $session->id]);
        });

        return response()->noContent();
    }

    public function react(Request $request, World $world, WorldSession $session, WorldResident $resident, ReactToCreatorMove $reactToCreatorMove, ResolveResidentRegion $resolveResidentRegion): JsonResponse
    {
        $validated = $request->validate([
            'kind' => ['required', 'in:'.implode(',', ReactToCreatorMove::KINDS)],
            'fromRegionId' => ['required_if:kind,'.implode(',', ReactToCreatorMove::MOVES), 'nullable', 'integer'],
            'fromZoneName' => ['nullable', 'string', 'max:255'],
            'poseName' => ['required_if:kind,posed', 'nullable', 'string', 'max:255'],
            'posture' => ['required_if:kind,posed', 'nullable', Rule::enum(Posture::class)],
            'toZoneId' => ['required_if:kind,walked', 'nullable', 'string', 'max:100'],
        ]);
        $isMove = in_array($validated['kind'], ReactToCreatorMove::MOVES, true);
        $fromRegion = $isMove ? $world->regions()->findOrFail($validated['fromRegionId']) : null;

        $toZone = $validated['kind'] === 'walked'
            ? $resolveResidentRegion->handle($session, $resident)->regionLayout()->zone($validated['toZoneId']) ?? abort(404)
            : null;

        $message = $reactToCreatorMove->handle($session, $resident, $validated['kind'], $fromRegion, $isMove ? $validated['fromZoneName'] ?? null : null, $validated['poseName'] ?? null, $validated['posture'] ?? null, $toZone['name'] ?? null);

        return response()->json(['messageId' => $message->id, 'line' => $message->content, 'expression' => $message->expression]);
    }

    public function opening(Request $request, World $world, WorldSession $session, WorldResident $resident, OpenConversationAsCreator $openConversation): JsonResponse
    {
        $otherId = $request->validate(['with' => ['required', 'integer']])['with'];
        $other = $world->residents()->whereKeyNot($resident->id)->findOrFail($otherId);

        return response()->json($openConversation->handle($session, $resident, $other));
    }
}
