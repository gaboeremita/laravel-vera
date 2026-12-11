<?php

namespace App\Services\Chat\Prompt;

use App\Contracts\PromptContributor;
use App\Directors\PromptDirector;
use App\DTOs\ChatTurnContext;

class LongTermMemoryPrompt implements PromptContributor
{
    public function contribute(ChatTurnContext $turn, PromptDirector $director): void
    {
        $director->withLongTermMemory($turn->conversation());
    }
}
