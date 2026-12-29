<?php

namespace App\Prompts\Subagents;

use App\Prompts\Prompt;

/**
 * Tells an assistant when to have a report reviewed.
 */
class RequestReviewToolPrompt extends Prompt
{
    public const string MESSAGE = 'What you tell the user now: that the answer is being checked. It ends your reply, in place of any text you write next to this call. When your instructions ask for an emotion or pose tag, it goes at its start.';

    public const string QUESTION = 'The question the answer is for, complete on its own, with the names, dates and definitions from this conversation written out.';

    public const string DRAFT = 'Your full answer as you would give it to the user, with every figure and its period.';

    public const string METHOD = 'How to check it, when a skill you opened has a guide for the review: the names of the skill and of the file to open, and the period, tables and accounts you used.';

    protected function parts(): array
    {
        return [
            <<<'TEXT'
                Has a separate reviewer check a full report against the data before the user gets it. Your reply ends here, and you continue with the review once it is ready.
                Use it only for a full report the user asked for, or when the user asks you to have an answer reviewed. When the skill you follow says how its report is checked, do what it says.
                A review makes the user wait much longer, so give every other answer directly, also when it explains why something happened. Check its figures and causes yourself, and say how sure you are of each cause.
                TEXT,
        ];
    }
}
