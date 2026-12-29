<?php

namespace App\Prompts\Programs;

use App\Contracts\AgentTool;
use App\Services\AgentLoop\Tools\EarlierResultTool;
use App\Services\Programs\ProgramRunner;

/**
 * Tells an agent whose data tools exist only inside its programs how to work with them.
 */
class RunDataProgramToolPrompt extends RunProgramToolPrompt
{
    public const string ONE_CALL = 'This program made one call, and every program costs you a step. List what your task still leaves open, and answer all of it in the next program: from the tables you already loaded, and with a call for each one still missing.';

    public function noteAfter(int $calls): ?string
    {
        return $calls === 1 ? self::ONE_CALL : null;
    }

    protected function usage(): string
    {
        return <<<'TEXT'
            Programs are your way to the data and to every calculation. You read only what a program returns or prints. Load many things together, look at what came back, and then calculate in shorter programs:
            1. Learn what the data holds. One program prints the overview of every source you may need, and the next one prints the details of all the tables you chose. Use what your task already tells you, and look up only the rest.
            2. Answer several questions of your task in one program, each result under its title:

            orders = office__query(sql="SELECT ...")
            print("Orders by month", orders.head(15), sep="\n")
            prices = office__query(sql="SELECT ...")
            print("Price changes", prices.head(15), sep="\n")

            Bring one small table for each question, already filtered and totalled by its source, and read single records for the few cases that explain a figure.
            3. Calculate from the tables you have loaded and seen, with the columns that tables lists. Answer the questions that share a table in one program of up to about 30 lines, and start another program for the next table.
            4. Go deeper only where those results leave a question of the task open, again with everything that is open in one program. What you loaded and checked stays valid, so use it as it is.
            TEXT;
    }

    protected function functions(): string
    {
        $earlierResult = EarlierResultTool::NAME;
        $described = implode("\n", array_map($this->describe(...), $this->tools));

        return <<<TEXT
            A program calls these functions with their arguments written by name:
            - {$earlierResult}(result_id="..."): the whole table of a result with that resultId.
            {$described}
            TEXT;
    }

    private function describe(AgentTool $tool): string
    {
        $arguments = json_encode($tool->parameters()['properties'] ?? (object) [], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);

        return '- '.ProgramRunner::functionName($tool).": {$tool->description()} Its arguments: {$arguments}";
    }
}
