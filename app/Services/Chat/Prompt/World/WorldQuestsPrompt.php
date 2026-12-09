<?php

namespace App\Services\Chat\Prompt\World;

use App\Actions\World\Quests\BuildQuestsPrompt;
use App\Contracts\PromptContributor;
use App\Directors\PromptDirector;
use App\DTOs\ChatTurnContext;
use App\Enums\TurnMode;
use App\Enums\TurnSection;

class WorldQuestsPrompt implements PromptContributor
{
    public function __construct(private readonly BuildQuestsPrompt $buildQuestsPrompt) {}

    public function contribute(ChatTurnContext $turn, PromptDirector $director): void
    {
        $world = $turn->world();
        $resident = $world?->sessionResident();

        if ($resident === null || ! ($turn->assistant->body->trades() || $turn->turnMode === TurnMode::Creator)) {
            return;
        }

        $prompt = $this->buildQuestsPrompt->handle($world->session, $resident, $turn->turnMode, $turn->supportsTools());
        if ($prompt !== null) {
            $director->addToTurn(TurnSection::RecentActivity, 'quests', $prompt);
        }
    }
}
