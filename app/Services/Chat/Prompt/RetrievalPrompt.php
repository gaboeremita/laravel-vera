<?php

namespace App\Services\Chat\Prompt;

use App\Actions\Archives\RetrieveForAnswer;
use App\Contracts\PromptContributor;
use App\Directors\PromptDirector;
use App\DTOs\ChatTurnContext;

class RetrievalPrompt implements PromptContributor
{
    public function __construct(private readonly RetrieveForAnswer $retrieveForAnswer) {}

    public function contribute(ChatTurnContext $turn, PromptDirector $director): void
    {
        $query = ($turn->message->continuation?->question ?? $turn->userMessage)->content;

        if (! empty($query)) {
            $director->withRetrieval($this->retrieveForAnswer->handle($turn->assistant, $query, $turn->userMessage, $turn->showsSources()));
        }
    }
}
