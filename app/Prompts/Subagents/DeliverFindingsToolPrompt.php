<?php

namespace App\Prompts\Subagents;

use App\Prompts\Prompt;

/**
 * Tells a subagent how to hand in its work.
 */
class DeliverFindingsToolPrompt extends Prompt
{
    public const string ANSWER = 'The finished answer to the task, in Markdown and in the form the task asks for. The assistant builds the answer for the user from it, so write it for that reader: the conclusion, what is behind it, how sure you are, and the figures that decide it, rounded as that reader would say them.';

    public const string SUPPORT = 'What the assistant needs to check or continue your work: where the figures come from, the resultId of each table worth charting, what you assumed, and what is missing or uncertain.';

    public const string EMPTY_ANSWER = 'Write the finished answer to the task in "answer".';

    public const string REMINDER = 'The app sends you this message: your work reaches the assistant only through deliver_findings. If a question of the task is still open, go on with it. If all are settled, hand in your finished work with that tool now.';

    protected function parts(): array
    {
        return ['Hands in your finished work and ends your run. Use it once every question of the task is settled. The assistant reads only what you write here, so it has to stand on its own.'];
    }
}
