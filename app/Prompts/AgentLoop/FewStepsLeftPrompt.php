<?php

namespace App\Prompts\AgentLoop;

use App\Prompts\Prompt;

/**
 * Tells an agent to finish while it still has steps for it.
 */
class FewStepsLeftPrompt extends Prompt
{
    protected function parts(): array
    {
        return ['Few steps are left, and each tool call uses one. Spend them on what the answer needs most. When much of the work is still open and you have a tool that starts subagents, hand it to them now. Otherwise write your answer.'];
    }
}
