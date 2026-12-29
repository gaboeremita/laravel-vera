<?php

namespace App\Prompts\AgentLoop;

use App\Enums\RunLimit;
use App\Prompts\Prompt;

/**
 * Asks an agent that reached a limit for the reply its turn ends with.
 */
class LimitReachedPrompt extends Prompt
{
    public function __construct(private readonly RunLimit $limit) {}

    protected function parts(): array
    {
        $reason = match ($this->limit) {
            RunLimit::Steps => 'you have used every step of this turn',
            RunLimit::Time => 'you have used all the time of this turn',
            RunLimit::Attempts => 'the same tool call kept failing',
        };

        return ["The app sends you this message: {$reason}, so this turn ends with the reply you write now. All work on the task stops here, and it only goes on if you get a new message. Give the results you have as your final reply, and say plainly that it is incomplete. List what is missing as work that was not done."];
    }
}
