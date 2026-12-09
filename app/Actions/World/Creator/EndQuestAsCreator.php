<?php

namespace App\Actions\World\Creator;

use App\Actions\World\Quests\BroadcastQuestRuns;
use App\Actions\World\Quests\EndQuestRun;
use App\Enums\World\QuestStatus;
use App\Models\World\Quests\Quest;
use App\Models\World\Sessions\WorldSession;
use App\Models\World\Quests\WorldSessionQuest;
use RuntimeException;

class EndQuestAsCreator
{
    public function __construct(
        private readonly EndQuestRun $endQuestRun,
        private readonly BroadcastQuestRuns $broadcastQuestRuns,
    ) {}

    public function handle(WorldSession $session, Quest $quest, QuestStatus $outcome): WorldSessionQuest
    {
        $run = $session->latestRunOf($quest);
        if ($run?->status !== QuestStatus::Active) {
            throw new RuntimeException('That quest isn\'t going on.');
        }

        $this->endQuestRun->handle($run, $outcome, ['by' => 'creator'], byCreator: true);
        $this->broadcastQuestRuns->handle($session->id, [$run->fresh('quest')]);

        return $run;
    }
}
