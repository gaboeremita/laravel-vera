<?php

namespace App\Prompts\AgentLoop;

use App\Prompts\Prompt;
use App\Services\AgentLoop\Tools\OpenResultTool;

/**
 * Stands in the history for an old tool result that made room, and tells the
 * assistant how to read it again.
 */
class LeftOutResultPrompt extends Prompt
{
    public function __construct(private readonly ?string $resultId) {}

    protected function parts(): array
    {
        $again = $this->resultId === null
            ? 'call this tool again with the same arguments'
            : 'call '.OpenResultTool::NAME.' with its resultId';

        return ["You read this result earlier, and it is left out here to save room. When you need what it says, {$again}, so you work from the result itself and not from memory."];
    }
}
