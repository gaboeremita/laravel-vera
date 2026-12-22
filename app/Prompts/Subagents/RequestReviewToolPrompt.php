<?php

namespace App\Prompts\Subagents;

use App\Prompts\Prompt;

/**
 * Tells an assistant when to have its answer reviewed.
 */
class RequestReviewToolPrompt extends Prompt
{
    public const string MESSAGE = 'What you tell the user now: that the answer is being checked. It ends your reply.';

    public const string QUESTION = 'The question the answer is for, complete on its own, with the names, dates and definitions from this conversation written out.';

    public const string DRAFT = 'Your full answer as you would give it to the user, with every figure and its period.';

    public const string METHOD = 'How to check it, when a skill you opened has a guide for the review: the names of the skill and of the file to open, and the period, tables and accounts you used.';

    protected function parts(): array
    {
        return [
            <<<'TEXT'
                Has a separate reviewer check your answer against the data before the user gets it. Your reply ends here, and you continue with the review once it is ready.
                Use it when the answer is an analysis or a recommendation the user would act on. Answer directly when it is a lookup, a single figure or conversation.
                TEXT,
        ];
    }
}
