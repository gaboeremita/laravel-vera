<?php

namespace App\Services\Chat\Prompt;

use App\Contracts\PromptContributor;
use App\Directors\PromptDirector;
use App\DTOs\ChatTurnContext;

class SourcesPrompt implements PromptContributor
{
    public function contribute(ChatTurnContext $turn, PromptDirector $director): void
    {
        if ($turn->showsSources()) {
            $director->citingSources();
        }
    }
}
