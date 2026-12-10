<?php

namespace App\Http\Controllers\Api\World\Inventory;

use App\Actions\World\Inventory\DescribeHandover;
use App\Actions\World\Inventory\ResolveInventory;
use App\Actions\World\Inventory\TransferInventory;
use App\Enums\World\HandoverRequestStatus;
use App\Exceptions\World\InsufficientInventory;
use App\Http\Controllers\Controller;
use App\Http\Requests\World\StoreHandoverRequest;
use App\Models\Conversations\Conversation;
use App\Models\World\Inventory\HandoverRequest;
use App\Models\World\Sessions\WorldSession;
use App\Models\World\World;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class HandoverController extends Controller
{
    public function __construct(
        private readonly ResolveInventory $resolveInventory,
        private readonly TransferInventory $transferInventory,
        private readonly DescribeHandover $describeHandover,
    ) {}

    public function store(StoreHandoverRequest $request, World $world, WorldSession $session): JsonResponse
    {
        $resident = $session->residents()->findOrFail($request->integer('residentId'));
        $player = $this->resolveInventory->forPlayer($session);
        $before = $player->summary();
        $credits = $request->integer('credits');
        $items = $request->itemQuantities();

        $this->transferInventory->handle($player, $this->resolveInventory->forResident($session, $resident), $credits, $items, 'gift');

        return response()->json([
            'line' => "[{$player->displayName()} hands you {$this->describeHandover->handle($credits, $items)}]",
            ...$player->changesSince($before),
        ]);
    }

    public function answer(Request $request, World $world, WorldSession $session, int $handoverRequest): JsonResponse
    {
        $accept = $request->validate(['accept' => ['required', 'boolean']])['accept'];
        $player = $this->resolveInventory->forPlayer($session);
        $before = $player->summary();

        $answered = DB::transaction(function () use ($session, $handoverRequest, $accept, $player): ?HandoverRequest {
            $pending = $session->handoverRequests()->with('inventory')->lockForUpdate()->findOrFail($handoverRequest);
            if ($pending->status !== HandoverRequestStatus::Pending) {
                return null;
            }

            $status = HandoverRequestStatus::Declined;
            if ($accept) {
                try {
                    $this->transferInventory->handle($player, $pending->inventory, $pending->credits, $pending->itemQuantities(), $pending->reason);
                    $status = HandoverRequestStatus::Accepted;
                } catch (InsufficientInventory) {
                    $status = HandoverRequestStatus::Unaffordable;
                }
            }
            $pending->update(['status' => $status, 'answered_at' => now()]);

            return $pending;
        });

        if ($answered === null) {
            return response()->json(['message' => 'This request is no longer waiting for an answer.'], 409);
        }

        $what = $this->describeHandover->handle($answered->credits, $answered->itemQuantities());
        $name = $player->displayName();
        $line = match ($answered->status) {
            HandoverRequestStatus::Accepted => "[{$name} agrees and hands you {$what} {$answered->reason}]",
            HandoverRequestStatus::Unaffordable => "[{$name} can't give you {$what} {$answered->reason}: they don't have it]",
            default => "[{$name} declines to give you {$what} {$answered->reason}]",
        };

        return response()->json(['status' => $answered->status->value, 'line' => $line, ...$player->changesSince($before)]);
    }

    public function cancel(World $world, WorldSession $session, Conversation $conversation): JsonResponse
    {
        $session->handoverRequests()
            ->where('conversation_id', $conversation->id)
            ->where('status', HandoverRequestStatus::Pending)
            ->update(['status' => HandoverRequestStatus::Cancelled, 'answered_at' => now()]);

        return response()->json(status: 204);
    }
}
