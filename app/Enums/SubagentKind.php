<?php

namespace App\Enums;

use App\Prompts\Prompt;
use App\Prompts\Subagents\ResearcherPrompt;
use App\Prompts\Subagents\ReviewerPrompt;

enum SubagentKind: string
{
    case Researcher = 'researcher';
    case Reviewer = 'reviewer';

    public function instructions(): Prompt
    {
        return match ($this) {
            self::Researcher => new ResearcherPrompt,
            self::Reviewer => new ReviewerPrompt,
        };
    }
}
