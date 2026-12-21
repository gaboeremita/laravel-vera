<?php

namespace App\Prompts\Programs;

use App\Prompts\Prompt;
use App\Services\AgentLoop\Tools\EarlierResultTool;

/**
 * Tells an assistant when a program is worth writing and what it can use.
 */
class RunProgramToolPrompt extends Prompt
{
    public const string CODE = 'The whole Python program. Its first lines load the data with the functions, such as sales = earlier_result(result_id="...") for a query you already ran. Its last lines set result.';

    /**
     * @param  list<string>  $functions  the functions that call the assistant's tools
     */
    public function __construct(private readonly array $functions) {}

    protected function parts(): array
    {
        return [
            <<<'TEXT'
                Runs a Python program you write and gives you back its result. pandas is ready as pd and numpy as np.
                Use it when an answer takes several calculations or combines several results: the change, share and difference of every group, figures from two sources side by side, trends, correlations or scenarios. One program does all of them at once.
                Call a tool directly when one lookup answers the question, and use the calculator for one or two sums.
                TEXT,
            $this->functionsPart(),
            <<<'TEXT'
                Set result to one table with everything you want back, with clear column names and rounded figures. It comes back with a resultId: pass that to show_chart to draw it. Print only what doesn't belong in the table, such as a grand total.
                Each program starts empty, so write everything it needs in it. When it fails you get the error and its line: correct that line and run the whole program again.
                TEXT,
        ];
    }

    private function functionsPart(): string
    {
        $earlierResult = EarlierResultTool::NAME;
        $toolFunctions = $this->functions === [] ? '' : "\n- ".implode(', ', $this->functions).': each takes the arguments of the tool of that name.';

        return <<<TEXT
            The program gets its data itself, by calling functions with their arguments written by name:
            - {$earlierResult}(result_id="...") returns the table of a result you already have, such as a query you just ran.{$toolFunctions}
            A result with columns and rows arrives as a finished pandas DataFrame, with numbers as numbers and dates as text:

            sales = {$earlierResult}(result_id="k3x9ab")
            sales["share"] = (sales["amount"] / sales["amount"].sum() * 100).round(1)
            result = sales.sort_values("amount", ascending=False)

            Any other result arrives as text or as Python values. A function raises ToolError with the tool's message when the tool refuses the call or cut rows off.
            Learn the names of tables and columns with direct calls first. Every figure of the data comes from one of these functions, so it reaches the calculation exactly as the source has it. Let the query filter and total the rows, and do the changes, shares, rounding and statistics in Python.
            TEXT;
    }
}
