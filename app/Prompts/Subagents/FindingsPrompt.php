<?php

namespace App\Prompts\Subagents;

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
                SubagentKind::Researcher => 'The app sends you this message: the subagents you started have finished. Answer the question that led to them from their findings below. Compare findings that disagree and check the data where it decides the answer. Say plainly which part is missing when one failed or was stopped.',
                SubagentKind::Reviewer => 'The app sends you this message: the review of your answer is below. Verify each problem it reports, correct your answer where the data supports it, and give the user the full final answer. Only the reviewer has read your draft, so write the corrected answer as the first version the user reads, and leave the draft and its corrections out of it. When the review changes something you told the user in an earlier message, say what changed. State a cause the review found unproven as a possibility. Tell them plainly when the review failed or was stopped, so the answer is unchecked.',
            },
            'The user sees only your reply, so write everything they need in it.',
            ...$this->subagents->map($this->report(...)),
        ];
    }

    private function report(Subagent $subagent): string
    {
        return $this->tagged('subagent', implode("\n\n", array_filter([
            "Task: {$subagent->title}",
            match ($subagent->status) {
                SubagentStatus::Done => $subagent->findings,
                SubagentStatus::Stopped => 'The user stopped it before it finished.',
                default => "It failed: {$subagent->error}",
            },
        ])));
    }
}
