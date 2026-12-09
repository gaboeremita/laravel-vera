<?php

namespace App\Services\Chat\Prompt\World;

use App\Actions\World\Facts\BuildFactsPrompt;
use App\Contracts\PromptContributor;
use App\Directors\PromptDirector;
use App\DTOs\ChatTurnContext;
use App\Enums\TurnSection;

class WorldFactsPrompt implements PromptContributor
{
    public function __construct(private readonly BuildFactsPrompt $buildFactsPrompt) {}

    /**
     * The secrets the resident keeps or wants to learn, for a model that can act on them with tools.
     */
    public function contribute(ChatTurnContext $turn, PromptDirector $director): void
    {
        $world = $turn->world();
        $resident = $world?->sessionResident();

        if ($resident === null || ! $turn->supportsTools()) {
            return;
        }

        $prompt = $this->buildFactsPrompt->handle($world->session, $resident, $turn->turnMode);
        if ($prompt !== null) {
            $director->addToTurn(TurnSection::RecentActivity, 'facts', $prompt);
        }
    }
}
