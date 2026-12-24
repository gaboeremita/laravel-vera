<?php

namespace App\Prompts\AgentLoop;

use App\Prompts\Prompt;

/**
 * Tells an agent that the user gave it more steps or time, after it stopped at a limit.
 */
class GoOnPrompt extends Prompt
{
    protected function parts(): array
    {
        return ['The app sends you this message: the user lets you go on with the task. Continue from where you stopped, with the results you already have above. Spend your steps on what is still missing. What you hand in at the end is the only text that gets read, so write in it everything you found from the start.'];
    }
}
