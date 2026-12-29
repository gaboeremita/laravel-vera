<?php

namespace App\Actions\Subagents;

use App\Enums\SubagentKind;
use App\Jobs\RunSubagent;
use App\Models\Conversations\Message;
use App\Models\Conversations\Subagent;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Throwable;

class StartSubagents
{
    /**
     * Queues one subagent per task, whose assistant continues once the last one
     * has finished.
     *
     * @param  Message  $question  the user's message that led to them
     * @param  list<array{title: string, task: string, aiModelId: int}>  $tasks
     * @return string the run they share
     */
    public function handle(Message $question, SubagentKind $kind, array $tasks): string
    {
        $run = (string) Str::uuid();
        $subagents = DB::transaction(fn (): Collection => collect($tasks)->map(fn (array $task): Subagent => $question->subagents()->create([
            'run' => $run,
            'kind' => $kind,
            'title' => $task['title'],
            'task' => $task['task'],
            'ai_model_id' => $task['aiModelId'],
        ])));

        try {
            $subagents->each(fn (Subagent $subagent) => RunSubagent::dispatch($subagent));
        } catch (Throwable $e) {
            Subagent::inRun($run)->delete();

            throw $e;
        }

        return $run;
    }
}
