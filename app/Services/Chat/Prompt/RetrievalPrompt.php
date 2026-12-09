<?php

namespace App\Services\Chat\Prompt;

use App\Contracts\PromptContributor;
use App\Directors\PromptDirector;
use App\DTOs\ChatTurnContext;

class RetrievalPrompt implements PromptContributor
{
    public function contribute(ChatTurnContext $turn, PromptDirector $director): void
    {
        $archive = $turn->assistant->archive;
        $query = $turn->userMessage->content;

        if ($archive && ! empty($query)) {
            $director->withRetrieval($query, $archive->id);
        }
    }
}
