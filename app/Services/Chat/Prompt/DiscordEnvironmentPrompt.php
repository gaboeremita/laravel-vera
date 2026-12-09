<?php

namespace App\Services\Chat\Prompt;

use App\Contracts\PromptContributor;
use App\Directors\PromptDirector;
use App\DTOs\ChatTurnContext;

class DiscordEnvironmentPrompt implements PromptContributor
{
    public function contribute(ChatTurnContext $turn, PromptDirector $director): void
    {
        $director->withDiscordEnvironment($turn->conversation(), $turn->message->assistantUser);
    }
}
