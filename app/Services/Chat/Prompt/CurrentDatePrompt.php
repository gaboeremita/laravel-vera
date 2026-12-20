<?php

namespace App\Services\Chat\Prompt;

use App\Contracts\PromptContributor;
use App\Directors\PromptDirector;
use App\DTOs\ChatTurnContext;
use App\Enums\AssistantMode;
use App\Enums\TurnSection;

class CurrentDatePrompt implements PromptContributor
{
    /**
     * Tells an agent what day it is. A world has its own time.
     */
    public function contribute(ChatTurnContext $turn, PromptDirector $director): void
    {
        if ($turn->assistant->mode !== AssistantMode::Agent || $turn->world() !== null) {
            return;
        }

        $director->addToTurn(TurnSection::CurrentState, 'today', now()->format('l, j F Y'));
    }
}
