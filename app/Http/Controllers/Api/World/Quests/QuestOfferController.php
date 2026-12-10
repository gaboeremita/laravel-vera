<?php

namespace App\Http\Controllers\Api\World\Quests;

use App\Actions\World\Quests\BroadcastQuestRuns;
use App\Actions\World\Quests\PlayerRunView;
use App\Actions\World\Quests\RecordQuestEvent;
use App\Actions\World\Quests\StartQuestRun;
use App\Actions\World\Quests\WithdrawQuestOffers;
use App\Enums\World\QuestEventType;
use App\Enums\World\QuestOfferStatus;
use App\Enums\World\QuestStatus;
use App\Events\World\Quests\QuestStateChanged;
use App\Http\Controllers\Controller;
use App\Models\Conversations\Conversation;
use App\Models\World\Quests\QuestOffer;
use App\Models\World\Sessions\WorldSession;
use App\Models\World\World;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class QuestOfferController extends Controller
{
    public function __construct(
        private readonly StartQuestRun $startQuestRun,
        private readonly RecordQuestEvent $recordQuestEvent,
        private readonly BroadcastQuestRuns $broadcastQuestRuns,
        private readonly PlayerRunView $playerRunView,
    ) {}

    /**
     * The player accepts or declines a giver's offer; the line tells the
     * giver as the player's next message.
     */
    public function answer(Request $request, World $world, WorldSession $session, int $offer): JsonResponse
    {
        $accept = $request->validate(['accept' => ['required', 'boolean']])['accept'];

        $answered = DB::transaction(function () use ($session, $offer, $accept): ?QuestOffer {
            $pending = $session->questOffers()->with('run.quest')->lockForUpdate()->findOrFail($offer);
            if ($pending->status !== QuestOfferStatus::Pending || $pending->run->status !== QuestStatus::Available) {
                return null;
            }

            $pending->update(['status' => $accept ? QuestOfferStatus::Accepted : QuestOfferStatus::Declined, 'answered_at' => now()]);
            if ($accept) {
                $this->startQuestRun->handle($pending->run, 'offer');
            } else {
                $this->recordQuestEvent->handle($pending->run, QuestEventType::OfferDeclined);
                QuestStateChanged::dispatch($session->id, "The user declined \"{$pending->run->quest->title}\"");
            }

            return $pending;
        });

        if ($answered === null) {
            return response()->json(['message' => 'This offer is no longer waiting for an answer.'], 409);
        }

        $run = $answered->run->fresh('quest');
        $title = $run->quest->title;
        if ($accept) {
            $this->broadcastQuestRuns->handle($session->id, [$run], [BroadcastQuestRuns::notice('questStarted', $run, $run->quest->description())]);
        }

        return response()->json([
            'status' => $answered->status->value,
            'line' => $accept ? "[You accept \"{$title}\"]" : "[You decline \"{$title}\" for now]",
            'run' => $this->playerRunView->handle($run),
        ]);
    }

    /**
     * Offers still waiting when the player leaves the conversation are withdrawn.
     */
    public function withdraw(World $world, WorldSession $session, Conversation $conversation, WithdrawQuestOffers $withdrawQuestOffers): JsonResponse
    {
        $withdrawQuestOffers->handle($session->questOffers()->where('conversation_id', $conversation->id));

        return response()->json(status: 204);
    }
}
