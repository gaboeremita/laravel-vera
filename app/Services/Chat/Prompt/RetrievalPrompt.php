<?php

namespace App\Services\Chat\Prompt;

use App\Actions\Archives\RetrieveArchiveEntries;
use App\Contracts\PromptContributor;
use App\Directors\PromptDirector;
use App\DTOs\ChatTurnContext;

class RetrievalPrompt implements PromptContributor
{
    public function __construct(private readonly RetrieveArchiveEntries $retrieveArchiveEntries) {}

    public function contribute(ChatTurnContext $turn, PromptDirector $director): void
    {
        $query = ($turn->message->continuation?->question ?? $turn->userMessage)->content;

        if (! empty($query)) {
            $director->withRetrieval($this->retrieveArchiveEntries->handle($turn->assistant, $query));
        }
    }
}
