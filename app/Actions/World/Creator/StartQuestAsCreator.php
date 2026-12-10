<?php

namespace App\Actions\World\Creator;

use App\Actions\World\Quests\BroadcastQuestRuns;
use App\Actions\World\Quests\StartQuestRun;
use App\Enums\World\QuestStatus;
use App\Exceptions\World\QuestChangeRejected;
use App\Models\World\Quests\Quest;
use App\Models\World\Quests\WorldSessionQuest;
use App\Models\World\Sessions\WorldSession;

/**
 * Starts a quest right now, whatever its requirements, with a fresh run when
 * the latest one has ended.
 */
class StartQuestAsCreator
{
    public function __construct(
        private readonly StartQuestRun $startQuestRun,
        private readonly BroadcastQuestRuns $broadcastQuestRuns,
    ) {}

    public function handle(WorldSession $session, Quest $quest): WorldSessionQuest
    {
        $run = $session->latestRunOf($quest);
        if ($run?->status === QuestStatus::Active) {
            throw new QuestChangeRejected('That quest is already going on.');
        }
        if ($run === null || $run->status->hasEnded()) {
            $run = $session->questRuns()->create(['quest_id' => $quest->id, 'run' => ($run?->run ?? 0) + 1, 'status' => QuestStatus::Available, 'state' => WorldSessionQuest::EMPTY_STATE]);
        }

        $this->startQuestRun->handle($run, 'creator', byCreator: true);
        $this->broadcastQuestRuns->handle($session->id, [$run->fresh('quest')]);

        return $run;
    }
}
