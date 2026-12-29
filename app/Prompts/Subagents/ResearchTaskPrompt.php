<?php

namespace App\Prompts\Subagents;

use App\Prompts\Prompt;

/**
 * The task an assistant gives a subagent to investigate.
 */
class ResearchTaskPrompt extends Prompt
{
    public function __construct(
        private readonly string $goal,
        private readonly string $expectedResult,
        private readonly string $data,
        private readonly string $limits,
    ) {}

    protected function parts(): array
    {
        return [
            $this->tagged('goal', $this->goal),
            $this->tagged('expected_result', $this->expectedResult),
            $this->tagged('data', $this->data),
            $this->tagged('limits', $this->limits),
        ];
    }
}
