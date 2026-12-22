<?php

namespace App\Prompts\Programs;

use App\Prompts\Prompt;
use App\Services\AgentLoop\ToolResultText;
use Illuminate\Support\Arr;

/**
 * Shows a subagent the programs that run before its own, with what they returned.
 */
class SharedProgramsPrompt extends Prompt
{
    /**
     * @param  list<array{arguments: array{code: string, skill?: string}, result: array<string, mixed>}>  $programs
     */
    public function __construct(private readonly array $programs) {}

    protected function parts(): array
    {
        return $this->programs === [] ? [] : [
            'The programs below run before your first one. Everything they define is ready in yours: the tables, the variables, the functions and the imports. Start from there, and look up only what they leave out.',
            ...array_map(fn (array $program): string => $this->tagged(
                'shared_program',
                $program['arguments']['code']."\n\nIt returned: ".ToolResultText::of(Arr::except($program['result'], 'note')),
            ), $this->programs),
        ];
    }
}
