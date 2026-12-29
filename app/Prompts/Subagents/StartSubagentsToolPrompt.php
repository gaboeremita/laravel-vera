<?php

namespace App\Prompts\Subagents;

use App\Prompts\Prompt;

/**
 * Tells an assistant what subagents are for, when to start them and how to
 * brief them.
 */
class StartSubagentsToolPrompt extends Prompt
{
    public const string MESSAGE = 'What you tell the user now: what is being looked into. It ends your reply, in place of any text you write next to this call. When your instructions ask for an emotion or pose tag, it goes at its start.';

    public const string TASKS = 'One task per subagent. Each has one question to answer, and together they answer all of it. When the skill you follow lists the questions, use those.';

    public const string TITLE = 'Names the task for the user in a few words.';

    public const string GOAL = 'What to find out, with the names, dates and definitions from this conversation written out, because the subagent reads only its task. Name the skill and the file it must follow, when a skill gives you one for it.';

    public const string EXPECTED_RESULT = 'Who will read the answer and what form it should take, such as a short section of a report or a table of prices by month. When the skill you follow describes the result, use its words. The subagent delivers everything you list here, so name only what that reader needs.';

    public const string DATA = 'Where to look, and what you already know about it. It starts with the programs you shared already run, so name the tables and variables to use from them.';

    public const string LIMITS = 'Where the task ends: the period, the scope, and what the other subagents cover.';

    protected function parts(): array
    {
        return [
            <<<'TEXT'
                Starts subagents: separate workers that each investigate one task at the same time, with read access to your data. Your reply ends here, the user can keep talking to you, and you continue with everything they found once the last one finishes.
                You can start more after reading what they found, when that raises a question the answer depends on.
                Use them when a question splits into parts that can be studied separately, each needing several lookups, such as three separate events that each need an explanation. Keep one event whole in a single task, with everything it touched.
                Work alone when you need one figure, a few lookups, or steps where each depends on the one before; that is faster and costs less.
                TEXT,
        ];
    }
}
