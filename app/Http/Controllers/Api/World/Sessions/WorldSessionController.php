<?php

namespace App\Http\Controllers\Api\World\Sessions;

use App\Actions\World\Inventory\DeleteItem;
use App\Actions\World\Quests\AnnounceZonesEntered;
use App\Actions\World\Quests\SyncSessionQuests;
use App\Actions\World\Quests\WithdrawQuestOffers;
use App\Actions\World\Regions\TravelThroughPassage;
use App\Actions\World\Sessions\LockSessionInRegion;
use App\Actions\World\Sessions\StockSession;
use App\Enums\World\HandoverRequestStatus;
use App\Events\World\Quests\PlayerEnteredRegion;
use App\Helpers\Points;
use App\Http\Controllers\Controller;
use App\Http\Requests\World\Sessions\TravelRequest;
use App\Models\World\Inventory\Item;
use App\Models\World\Sessions\WorldSession;
use App\Models\World\Sessions\WorldSessionObject;
use App\Models\World\Sessions\WorldSessionResident;
use App\Models\World\World;
use App\Models\World\WorldUser;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class WorldSessionController extends Controller
{
    public function index(Request $request, World $world): JsonResponse
    {
        $sessions = $this->worldUser($request, $world)->sessions()
            ->with(['residentStates', 'objectStates'])
            ->withCount('conversations')
            ->orderByDesc('updated_at')
            ->get(['id', 'title', 'region_id', 'position', 'arrival_facing', 'creator_mode_at', 'frozen_resident_ids', 'updated_at'])
            ->map(fn (WorldSession $session) => [
                'id' => $session->id,
                'title' => $session->title,
                'regionId' => $session->region_id,
                'position' => $session->position,
                'arrivalFacing' => $session->arrival_facing,
                'hasConversations' => $session->conversations_count > 0,
                'creatorUnlocked' => $session->creator_mode_at !== null,
                'frozenResidentIds' => $session->frozen_resident_ids ?? [],
                'shimmeringResidentIds' => $session->residentIdsHoldingState(),
                'fakeShimmeringResidentIds' => $session->residentIdsHoldingFake(),
                'updated_at' => $session->updated_at,
                'residentStates' => $session->residentStates->mapWithKeys(fn (WorldSessionResident $state) => [$state->world_resident_id => [
                    'regionId' => $state->region_id,
                    'position' => $state->position,
                    'rotation' => $state->rotation,
                    'spotId' => $state->spot_id,
                    'activityId' => $state->activity_id,
                    'posture' => $state->posture->value,
                    'exitPosition' => $state->exit_position,
                ]]),
                'objectStates' => $session->objectStates->map(fn (WorldSessionObject $state) => [
                    'regionId' => $state->region_id,
                    'objectId' => $state->object_id,
                    'state' => $state->state,
                ])->values(),
            ]);

        return response()->json($sessions);
    }

    public function store(Request $request, World $world, StockSession $stockSession, SyncSessionQuests $syncSessionQuests, AnnounceZonesEntered $announceZonesEntered): JsonResponse
    {
        $worldUser = $this->worldUser($request, $world);
        $spawn = $this->requireSpawn($world);

        $session = DB::transaction(function () use ($worldUser, $world, $spawn, $stockSession): WorldSession {
            $session = $worldUser->sessions()->create(['title' => 'New session', 'region_id' => $world->spawn_region_id, 'position' => $spawn['arrival'], 'arrival_facing' => $spawn['facing']]);
            $stockSession->handle($session);

            return $session;
        });

        $syncSessionQuests->handle($session);
        PlayerEnteredRegion::dispatch($session->id, $session->region_id);
        $announceZonesEntered->handle($session->id, $world->spawnRegion, null, $spawn['arrival']);

        return response()->json($session, 201);
    }

    /**
     * Puts a session whose region no longer exists in front of the spawn point.
     */
    public function resume(World $world, WorldSession $session, SyncSessionQuests $syncSessionQuests, WithdrawQuestOffers $withdrawQuestOffers): JsonResponse
    {
        $session->handoverRequests()->where('status', HandoverRequestStatus::Pending)->update(['status' => HandoverRequestStatus::Cancelled, 'answered_at' => now()]);
        $withdrawQuestOffers->handle($session->questOffers());

        if ($session->region_id === null) {
            $spawn = $this->requireSpawn($world);
            $session->update(['region_id' => $world->spawn_region_id, 'position' => $spawn['arrival'], 'arrival_facing' => $spawn['facing']]);
        }

        $syncSessionQuests->handle($session);

        return response()->json(['regionId' => $session->region_id, 'position' => $session->position, 'arrivalFacing' => $session->arrival_facing]);
    }

    public function travel(TravelRequest $request, World $world, WorldSession $session, TravelThroughPassage $travelThroughPassage): JsonResponse
    {
        $followers = $world->residents()->with('assistant')->findOrFail($request->validated('followerIds', []));

        return response()->json($travelThroughPassage->handle($session, $request->integer('regionId'), $request->validated('passageId'), $followers));
    }

    public function update(Request $request, World $world, WorldSession $session): JsonResponse
    {
        $validated = $request->validate([
            'title' => ['required', 'string', 'max:100'],
        ]);

        $session->update(['title' => $validated['title']]);

        return response()->json($session);
    }

    public function updatePosition(Request $request, World $world, WorldSession $session, LockSessionInRegion $lockSessionInRegion, AnnounceZonesEntered $announceZonesEntered): JsonResponse
    {
        $validated = $request->validate(['regionId' => ['required', 'integer'], ...Points::rules('position')]);

        [$saved, $from] = DB::transaction(function () use ($request, $session, $validated, $lockSessionInRegion): array {
            $locked = $lockSessionInRegion->handle($session, $request->integer('regionId'));
            $from = $locked->position;
            $locked->update(['position' => $validated['position'], 'arrival_facing' => null]);

            return [$locked, $from];
        });
        $announceZonesEntered->handle($saved->id, $saved->region()->firstOrFail(), $from, $validated['position']);

        return response()->json($saved);
    }

    public function destroy(World $world, WorldSession $session, DeleteItem $deleteItem): JsonResponse
    {
        Item::where('world_session_id', $session->id)->get()->each(fn (Item $item) => $deleteItem->handle($item));
        $session->delete();

        return response()->json(status: 204);
    }

    private function worldUser(Request $request, World $world): WorldUser
    {
        return $world->worldUsers()->whereBelongsTo($request->user())->firstOrFail();
    }

    /**
     * @return array{id: string, name: string, arrival: array{x: float, y: float, z: float}, facing: float}
     *
     * @throws ValidationException
     */
    private function requireSpawn(World $world): array
    {
        return $world->spawnPassage() ?? throw ValidationException::withMessages(['world' => 'Choose a spawn point for this world first.']);
    }
}
