<?php

namespace App\Actions\Subagents;

use App\Enums\RunLimit;
use App\Enums\SubagentStatus;
use App\Jobs\RunSubagent;
use App\Models\Conversations\Subagent;
use Illuminate\Support\Facades\DB;

class ResumeSubagent
{
    /**
     * Queues a paused subagent again. Its time always starts over, and one that
     * ran out of steps gets more of them.
     */
    public function handle(Subagent $subagent): void
    {
        $extraSteps = $subagent->extra_steps + ($subagent->limit_reached === RunLimit::Steps ? config('agent.extra_steps') : 0);

        DB::transaction(function () use ($subagent, $extraSteps): void {
            if ($subagent->moveTo(SubagentStatus::Waiting, ['extra_steps' => $extraSteps, 'limit_reached' => null, 'findings' => null], from: SubagentStatus::Paused)) {
                RunSubagent::dispatch($subagent);
            }
        });
    }
}
