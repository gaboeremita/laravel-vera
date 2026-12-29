<?php

namespace App\Prompts\Subagents;

use App\DTOs\DataTable;
use App\Enums\SubagentKind;
use App\Enums\SubagentStatus;
use App\Models\Conversations\Subagent;
use App\Prompts\Prompt;
use Illuminate\Support\Collection;

/**
 * Gives an assistant what its subagents found, for it to continue with.
 */
class FindingsPrompt extends Prompt
{
    /**
     * @param  Collection<int, Subagent>  $subagents  the ones of a run
     */
    public function __construct(private readonly Collection $subagents) {}

    protected function parts(): array
    {
        return [
            match ($this->subagents->first()->kind) {
                SubagentKind::Researcher => 'The app sends you this message: the subagents you started have finished. Go on with the question that led to them, from their findings below and with the next step of the skill you are following, if any. Compare findings that disagree and check the data where it decides the answer. When the findings leave open something the answer depends on, look it up, or start more subagents for it while you have that tool. Otherwise answer the question. Say plainly which part is missing when one failed, was stopped or ran out of steps or time.',
                SubagentKind::Reviewer => 'The app sends you this message: the review of your answer is below. Verify each problem it reports, correct your answer where the data supports it, and give the user the full final answer. When it found a part missing that needs a study of its own, such as options to compare, start subagents for that part while you have that tool, and give the final answer after they finish. Only the reviewer has read your draft, so write the corrected answer as the first version the user reads, and leave the draft and its corrections out of it. When the review changes something you told the user in an earlier message, say what changed. State a cause the review found unproven as a possibility. Tell them plainly when the review failed, was stopped or ran out of steps or time, and which part of the answer is unchecked.',
            },
            'The user sees only your reply, so write everything they need in it. When the answer is a report and you have deliver_report, hand it in with that tool, which makes the report your whole reply.',
            ...$this->subagents->map($this->report(...)),
        ];
    }

    private function report(Subagent $subagent): string
    {
        return $this->tagged('subagent', implode("\n\n", array_filter([
            "Task: {$subagent->title}",
            match ($subagent->status) {
                SubagentStatus::Done => $subagent->findings.($subagent->limit_reached === null ? '' : "\n\nIt stopped after using {$subagent->limit_reached->used(count($subagent->tool_calls))}, so these findings are incomplete."),
                SubagentStatus::Stopped => 'The user stopped it before it finished.',
                default => "It failed: {$subagent->error}",
            },
            $this->tables($subagent),
        ])));
    }

    /**
     * The columns of the tables it names, for charts and programs to use them as they are.
     */
    private function tables(Subagent $subagent): string
    {
        return collect($subagent->tablesInFindings())
            ->map(fn (DataTable $table, string $id): string => "Table {$id}: ".count($table->rows).' rows, columns '.implode(', ', $table->columns))
            ->implode("\n");
    }
}
