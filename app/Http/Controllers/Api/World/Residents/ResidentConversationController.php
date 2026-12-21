<?php

namespace App\Http\Controllers\Api\World\Residents;

use App\Actions\World\Residents\GenerateResidentConversationTurn;
use App\Actions\World\Residents\StartResidentConversation;
use App\Enums\ConversationStatus;
use App\Enums\Posture;
use App\Http\Controllers\Controller;
use App\Http\Requests\World\Residents\StoreResidentConversationRequest;
use App\Http\Requests\World\Residents\StoreResidentConversationTurnRequest;
use App\Http\Resources\ConversationTranscriptResource;
use App\Models\Conversations\Conversation;
use App\Models\World\Residents\WorldResident;
use App\Models\World\Sessions\WorldSession;
use App\Models\World\World;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Conversations between residents while the user is in the world: their
 * turns, the user stopping them, and the user listening in.
 */
class ResidentConversationController extends Controller
{
    /**
     * A resident has reached the one they wanted to talk to: their conversation
     * starts, or picks up where it stopped, with their opening line.
     */
    public function store(StoreResidentConversationRequest $request, World $world, WorldSession $session, WorldResident $resident, StartResidentConversation $startConversation): JsonResponse
    {
        $other = $world->residents()->whereKeyNot($resident->id)->findOrFail($request->validated('with'));

        $otherIsTalking = Conversation::liveInSession($session->id)
            ->involving($other->assistant)
            ->get()
            ->contains(fn (Conversation $conversation) => ! $conversation->involves($resident->assistant));
        abort_if($otherIsTalking, 409, "{$other->assistant->name} is busy talking with someone else.");

        $conversation = $startConversation->handle($session, $resident, $other, $request->validated('line'), $request->validated('expression'));

        return response()->json(['conversationId' => $conversation->id], 201);
    }

    public function show(World $world, WorldSession $session, Conversation $residentConversation): ConversationTranscriptResource
    {
        return new ConversationTranscriptResource($residentConversation->load(['messages' => fn ($query) => $query->shownToUser()]));
    }

    public function turn(StoreResidentConversationTurnRequest $request, World $world, WorldSession $session, Conversation $residentConversation, GenerateResidentConversationTurn $generateTurn): JsonResponse
    {
        $residents = $world->residents()->get(['id', 'assistant_id']);
        $posturesByAssistantId = collect($request->validated('postures') ?? [])
            ->mapWithKeys(fn (string $posture, int|string $residentId) => [$residents->firstWhere('id', (int) $residentId)?->assistant_id => Posture::from($posture)])
            ->filter(fn (Posture $posture, int|string $assistantId) => $assistantId !== '')
            ->all();

        $result = $generateTurn->handle($residentConversation, $session, $request->validated('positions'), $posturesByAssistantId);
        $message = $result['message'] ?? null;
        $residentIds = $residents->pluck('id', 'assistant_id');

        return response()->json([
            'status' => $result['status'],
            'retryIn' => $result['retryIn'] ?? null,
            'message' => $message === null ? null : [
                'id' => $message->id,
                'residentId' => $residentIds[$message->speaker_id] ?? null,
                'content' => $message->content,
                'pose' => $result['pose'] ?? null,
            ],
            'shimmeringResidentIds' => $session->residentIdsHoldingState(),
            'fakeShimmeringResidentIds' => $session->residentIdsHoldingFake(),
        ], $result['status'] === 'wait' ? 429 : 200);
    }

    public function pause(World $world, WorldSession $session, Conversation $residentConversation): JsonResponse
    {
        $residentConversation->update(['status' => ConversationStatus::Paused]);

        return response()->json(['status' => $residentConversation->status->value]);
    }

    public function observe(Request $request, World $world, WorldSession $session, Conversation $residentConversation): JsonResponse
    {
        $residentConversation->observers()->firstOrCreate([
            'observer_type' => $request->user()->getMorphClass(),
            'observer_id' => $request->user()->id,
        ]);

        return response()->json(['observing' => true], 201);
    }
}
