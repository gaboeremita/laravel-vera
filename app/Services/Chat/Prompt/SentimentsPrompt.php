<?php

namespace App\Services\Chat\Prompt;

use App\Actions\Assistants\BuildSentimentsPrompt;
use App\Contracts\PromptContributor;
use App\Directors\PromptDirector;
use App\DTOs\ChatTurnContext;
use App\Enums\TurnSection;

class SentimentsPrompt implements PromptContributor
{
    public function __construct(private readonly BuildSentimentsPrompt $buildSentimentsPrompt) {}

    public function contribute(ChatTurnContext $turn, PromptDirector $director): void
    {
        if ($turn->sentiment === null) {
            return;
        }

        $prompt = $this->buildSentimentsPrompt->handle($turn->sentiment, $turn->turnMode, $turn->supportsTools() && $turn->assistant->hasTool('adjust_sentiments'));
        if ($prompt !== null) {
            $director->addToTurn(TurnSection::RelationshipState, 'sentiments', $prompt);
        }
    }
}
