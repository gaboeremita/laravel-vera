<?php

namespace App\Services\Chat\Prompt\World;

use App\Actions\World\Residents\AppendWorldConversationContext;
use App\Contracts\PromptContributor;
use App\Directors\PromptDirector;
use App\DTOs\ChatTurnContext;

class WorldScenePrompt implements PromptContributor
{
    public function __construct(private readonly AppendWorldConversationContext $appendWorldConversationContext) {}

    /**
     * Where the resident is and what is going on around them, and what they
     * said lately to others in the session the conversation belongs to.
     */
    public function contribute(ChatTurnContext $turn, PromptDirector $director): void
    {
        $world = $turn->world();
        if ($world !== null) {
            $this->appendWorldConversationContext->handle($director, $turn->assistant, $world->region, $world->positions, $world->session, $world->userActivity, $world->stackedSpots, residentActivity: $world->residentActivity, current: $turn->conversation(), withUser: true);
        }

        $conversationSession = $turn->conversation()->worldSession;
        if ($world?->session === null && $conversationSession !== null) {
            $this->appendWorldConversationContext->appendConversationsWithOthers($director, $turn->assistant, $conversationSession, $turn->conversation());
        }
    }
}
