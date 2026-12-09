<?php

namespace App\Services\Chat\Tools\World;

use App\Actions\World\Quests\OfferMoment;
use App\Contracts\ReportsTurnOutcome;
use App\Contracts\ToolProvider;
use App\DTOs\ChatTurnContext;
use App\Enums\TurnMode;
use App\Events\World\Quests\PlayerTalkedTo;
use App\Services\AgentLoop\Tools\World\Quests\AssessQuestTool;
use App\Services\AgentLoop\Tools\World\Quests\CheckOfferConditionTool;
use App\Services\AgentLoop\Tools\World\Quests\EditQuestTool;
use App\Services\AgentLoop\Tools\World\Quests\EndQuestTool;
use App\Services\AgentLoop\Tools\World\Quests\GrantFlagTool;
use App\Services\AgentLoop\Tools\World\Quests\OfferQuestTool;
use App\Services\AgentLoop\Tools\World\Quests\ResetQuestTool;
use App\Services\AgentLoop\Tools\World\Quests\SetBeatTool;
use App\Services\AgentLoop\Tools\World\Quests\SetQuestFlagTool;
use App\Services\AgentLoop\Tools\World\Quests\SignalQuestionTool;
use App\Services\AgentLoop\Tools\World\Quests\StartQuestTool;

class WorldQuestTools implements ReportsTurnOutcome, ToolProvider
{
    private ?OfferQuestTool $offerQuest = null;

    public function tools(ChatTurnContext $turn): array
    {
        $world = $turn->world();
        $resident = $world?->sessionResident();
        if ($resident === null || ! $turn->supportsTools() || ! ($turn->assistant->body->trades() || $turn->turnMode === TurnMode::Creator)) {
            return [];
        }

        $session = $world->session;
        $conversation = $turn->conversation();
        $moment = new OfferMoment($session, $resident, $world->region, $world->positions);
        $tools = [];

        $grantFlag = new GrantFlagTool($session, $resident);
        if ($grantFlag->grantable()->isNotEmpty()) {
            $tools[] = $grantFlag;
        }

        $signalQuestion = new SignalQuestionTool($session, $conversation, $resident);
        if ($signalQuestion->signallable()->isNotEmpty()) {
            $tools[] = $signalQuestion;
        }

        $offerQuest = new OfferQuestTool($session, $conversation, $resident, $moment);
        if ($offerQuest->offerable()->isNotEmpty()) {
            $tools[] = $this->offerQuest = $offerQuest;
        }

        $checkOfferCondition = new CheckOfferConditionTool($offerQuest, $moment);
        if ($checkOfferCondition->checkable()->isNotEmpty()) {
            $tools[] = $checkOfferCondition;
            $offerQuest->recordChecksOf($checkOfferCondition);
        }

        if ($turn->turnMode === TurnMode::Creator) {
            array_push($tools, new StartQuestTool($session), new EndQuestTool($session), new ResetQuestTool($session), new SetBeatTool($session), new SetQuestFlagTool($session), new AssessQuestTool($session), new EditQuestTool($session));
        }

        return $tools;
    }

    /**
     * Tells the quests the player talked to the resident, and returns the quest the resident offered.
     */
    public function outcome(ChatTurnContext $turn, string $reply): array
    {
        $world = $turn->world();
        $resident = $world?->sessionResident();
        if ($resident !== null) {
            PlayerTalkedTo::dispatch($world->session->id, $resident->id);
        }

        return $this->offerQuest?->offer !== null ? ['questOffer' => $this->offerQuest->offer->toPayload()] : [];
    }
}
