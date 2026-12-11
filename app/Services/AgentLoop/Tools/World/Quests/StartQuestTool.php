<?php

namespace App\Services\AgentLoop\Tools\World\Quests;

use App\Actions\World\Creator\StartQuestAsCreator;
use App\Models\World\Sessions\WorldSession;

class StartQuestTool extends CreatorQuestTool
{
    public function __construct(
        WorldSession $session,
        private readonly StartQuestAsCreator $startQuestAsCreator,
    ) {
        parent::__construct($session);
    }

    public function name(): string
    {
        return 'start_quest';
    }

    public function description(): string
    {
        return 'Starts a quest for the user right now, whatever its requirements, when the creator asks.';
    }

    public function parameters(): array
    {
        return ['type' => 'object', 'properties' => ['quest' => $this->questParameter()], 'required' => ['quest']];
    }

    public function handle(array $arguments): array
    {
        $this->startQuestAsCreator->handle($this->session, $this->quest($arguments));

        return ['status' => 'started'];
    }
}
