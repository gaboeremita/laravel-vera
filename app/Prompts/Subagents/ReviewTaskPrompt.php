<?php

namespace App\Prompts\Subagents;

use App\Prompts\Prompt;

/**
 * The answer an assistant gives a subagent to check, with its question.
 */
class ReviewTaskPrompt extends Prompt
{
    public function __construct(
        private readonly string $question,
        private readonly string $draft,
        private readonly ?string $method,
    ) {}

    protected function parts(): array
    {
        return [
            $this->tagged('question', $this->question),
            $this->tagged('answer', $this->draft),
            blank($this->method) ? '' : $this->tagged('method', $this->method),
        ];
    }
}
