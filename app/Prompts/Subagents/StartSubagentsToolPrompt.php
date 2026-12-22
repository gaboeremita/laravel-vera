<?php

namespace App\Prompts\Subagents;

use App\Prompts\Prompt;

/**
 * Tells an assistant what subagents are for, when to start them and how to
 * brief them.
 */
class StartSubagentsToolPrompt extends Prompt
{
    public const string MESSAGE = 'What you tell the user now: what is being looked into. It ends your reply.';

    public const string TASKS = 'One task per subagent. Each covers its own part of the question, and together they cover all of it.';

    public const string TITLE = 'Names the task for the user in a few words.';

    public const string GOAL = 'What to find out, with the names, dates and definitions from this conversation written out, because the subagent reads only its task. Name the skill and the file it must follow, when a skill gives you one for it.';

    public const string EXPECTED_RESULT = 'What to bring back, such as which figures, in what unit, split by what.';

    public const string DATA = 'Where to look, and what you already know about it. It starts with the programs you shared already run, so name the tables and variables to use from them.';

    public const string LIMITS = 'Where the task ends: the period, the scope, and what the other subagents cover.';

    public const string EASY = 'True for finding, listing or extracting data, or running queries you have already spelled out. False for explaining causes, comparing or drawing conclusions, and whenever you are unsure.';

    protected function parts(): array
    {
        return [
            <<<'TEXT'
                Starts subagents: separate workers that each investigate one task at the same time, with read access to your data. Your reply ends here, the user can keep talking to you, and you continue with everything they found once the last one finishes.
                You can start more after reading what they found, when that raises a question the answer depends on.
                Use them when a question splits into parts that can be studied separately, each needing several lookups, such as why a result changed when sales, costs and prices each need their own study.
                Work alone when you need one figure, a few lookups, or steps where each depends on the one before; that is faster and costs less.
                TEXT,
        ];
    }
}
