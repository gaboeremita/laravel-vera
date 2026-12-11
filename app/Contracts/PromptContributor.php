<?php

namespace App\Contracts;

use App\Directors\PromptDirector;
use App\DTOs\ChatTurnContext;

/**
 * Adds one concern's sections to a chat turn's prompt, or leaves sections out, when it applies to the turn.
 */
interface PromptContributor
{
    public function contribute(ChatTurnContext $turn, PromptDirector $director): void;
}
