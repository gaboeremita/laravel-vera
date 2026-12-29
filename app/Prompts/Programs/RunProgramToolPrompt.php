<?php

namespace App\Prompts\Programs;

use App\Contracts\AgentTool;
use App\Prompts\Prompt;
use App\Services\AgentLoop\Tools\EarlierResultTool;
use App\Services\Programs\ProgramRunner;

/**
 * Tells an assistant when a program is worth writing and what it can use.
 */
class RunProgramToolPrompt extends Prompt
{
    public const string CODE = 'The Python program. It loads the data it still needs with the functions, uses what your earlier programs defined, and sets result in its last lines.';

    public const string SKILL = 'The skill whose code the program imports. Name it in every program that imports the code of a skill.';

    public const string SKILL_LEFT_OUT = 'To import the code of a skill, run the program again with the name of that skill in the skill argument.';

    public const string SHARE = 'True for the program that loads the data your subagents and the reviewer need. It runs for each of them before they start, and again for you when you go on after them, so all of you work with the same tables. Share it before you start them. It runs in an empty memory, so write everything it needs in it, and have it print what they should know, such as the names to filter by.';

    public const string SHARED = 'This program is shared: your subagents and the reviewer start with everything it defines and with what it returned. Your own memory holds only what shared programs define.';

    public const string NOTHING_DEFINED = 'What your earlier programs defined is gone. Only shared programs run again by themselves. Load and define the rest again in your next program.';

    /**
     * @param  list<AgentTool>  $tools  the ones programs can call
     */
    public function __construct(protected readonly array $tools) {}

    protected function parts(): array
    {
        return [
            <<<'TEXT'
                Runs a Python program you write and gives you back its result. pandas is ready as pd and numpy as np.
                Everything a program defines stays for your next ones until your reply ends: data, imports and functions. Load each table once, and build on it. After each program, tables lists the ones it made or changed, with their columns, so write the next program from those names. about has what the source says about the tables you loaded, such as the days their records cover and how to total them. Follow it when you calculate and when you write.
                TEXT,
            $this->usage(),
            $this->functions(),
            <<<'TEXT'
                A result with columns and rows arrives as a finished pandas DataFrame, with numbers as numbers and dates as text. Any other result arrives as text or as Python values. A function raises ToolError with the tool's message when the tool refuses the call or cut rows off.
                Python keeps some words for itself, such as from. Write an argument with one of those names with an underscore after it: from_="2026-01-01".
                Every figure of the data comes from one of these functions, so it reaches the calculation exactly as the source has it. Let the query filter and total the rows, and do the changes, shares, rounding and statistics in Python.
                Set result to one table with everything you want back, with clear column names and rounded figures. It comes back with a resultId: pass that to show_chart to draw it. Print only what doesn't belong in the table, such as a grand total.
                Give every table its own name, and write its columns as table["product"], because some names, such as product, count and size, mean something else after a dot.
                When a program fails you get the error and its line. What it defined before that line is still there, so correct it and go on from that point.
                TEXT,
        ];
    }

    /**
     * What to tell the agent after a program that called the functions this many times.
     */
    public function noteAfter(int $calls): ?string
    {
        return null;
    }

    /**
     * When a program is the right tool.
     */
    protected function usage(): string
    {
        return <<<'TEXT'
            Use it when an answer takes several calculations or combines several results: the change, share and difference of every group, figures from two sources side by side, trends, correlations or scenarios. One program does all of them at once.
            Call a tool directly when one lookup answers the question, and use the calculator for one or two sums. Learn the names of tables and columns with direct calls first.
            TEXT;
    }

    /**
     * What a program can call.
     */
    protected function functions(): string
    {
        $earlierResult = EarlierResultTool::NAME;
        $names = implode(', ', array_map(ProgramRunner::functionName(...), $this->tools));
        $toolFunctions = $names === '' ? '' : "\n- {$names}: each takes the arguments of the tool of that name.";

        return <<<TEXT
            The program gets its data itself, by calling functions with their arguments written by name:
            - {$earlierResult}(result_id="...") returns the whole table of a result you already have, such as a query you just ran.{$toolFunctions}

            sales = {$earlierResult}(result_id="k3x9ab")
            sales["share"] = (sales["amount"] / sales["amount"].sum() * 100).round(1)
            result = sales.sort_values("amount", ascending=False)
            TEXT;
    }
}
