<?php

namespace App\Listeners;

use App\Enums\SubagentStatus;
use App\Events\SubagentUpdated;
use App\Jobs\ContinueAfterSubagents;
use App\Models\Conversations\Subagent;

/**
 * Has the assistant continue once the last subagent of a run has finished.
 */
class ContinueWhenSubagentsFinish
{
    public function handle(SubagentUpdated $event): void
    {
        $subagent = $event->subagent;

        if ($subagent->status->isFinished() && Subagent::inRun($subagent->run)->whereIn('status', SubagentStatus::unfinished())->doesntExist()) {
            ContinueAfterSubagents::dispatch($subagent->run);
        }
    }
}
