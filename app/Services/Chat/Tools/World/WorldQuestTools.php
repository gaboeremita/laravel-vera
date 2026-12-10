<?php

namespace App\Services\Chat\Tools\World;

use App\Actions\World\Quests\OfferMoment;
use App\Contracts\AgentTool;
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
use Illuminate\Contracts\Container\Container;

class WorldQuestTools implements ReportsTurnOutcome, ToolProvider
{
    public function __construct(private readonly Container $container) {}

    private ?OfferQuestTool $offerQuest = null;

    public function tools(ChatTurnContext $turn): array
    {
        $world = $turn->world();
        $resident = $world?->resident;
        if ($resident === null || ! $turn->supportsTools() || ! ($turn->assistant->body->trades() || $turn->turnMode === TurnMode::Creator)) {
            return [];
        }

        $session = $world->session;
        $conversation = $turn->conversation();
        $moment = new OfferMoment($session, $resident, $world->region, $world->positions);
        $tools = [];

        $grantFlag = $this->container->make(GrantFlagTool::class, ['session' => $session, 'resident' => $resident]);
        if ($grantFlag->grantable()->isNotEmpty()) {
            $tools[] = $grantFlag;
        }

        $signalQuestion = $this->container->make(SignalQuestionTool::class, ['session' => $session, 'conversation' => $conversation, 'resident' => $resident]);
        if ($signalQuestion->signallable()->isNotEmpty()) {
            $tools[] = $signalQuestion;
        }

        $offerQuest = $this->container->make(OfferQuestTool::class, ['session' => $session, 'conversation' => $conversation, 'giver' => $resident, 'moment' => $moment]);
        if ($offerQuest->offerable()->isNotEmpty()) {
            $tools[] = $this->offerQuest = $offerQuest;
        }

        $checkOfferCondition = $this->container->make(CheckOfferConditionTool::class, ['offerQuest' => $offerQuest, 'moment' => $moment]);
        if ($checkOfferCondition->checkable()->isNotEmpty()) {
            $tools[] = $checkOfferCondition;
            $offerQuest->recordChecksOf($checkOfferCondition);
        }

        if ($turn->turnMode === TurnMode::Creator) {
            array_push($tools, ...array_map(
                fn (string $tool): AgentTool => $this->container->make($tool, ['session' => $session]),
                [StartQuestTool::class, EndQuestTool::class, ResetQuestTool::class, SetBeatTool::class, SetQuestFlagTool::class, AssessQuestTool::class, EditQuestTool::class],
            ));
        }

        return $tools;
    }

    /**
     * Tells the quests the player talked to the resident, and returns the quest the resident offered.
     */
    public function outcome(ChatTurnContext $turn, string $reply): array
    {
        $world = $turn->world();
        $resident = $world?->resident;
        if ($resident !== null) {
            PlayerTalkedTo::dispatch($world->session->id, $resident->id);
        }

        return $this->offerQuest?->offer !== null ? ['questOffer' => $this->offerQuest->offer->toPayload()] : [];
    }
}
