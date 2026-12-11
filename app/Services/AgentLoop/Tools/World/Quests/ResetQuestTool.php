<?php

namespace App\Services\AgentLoop\Tools\World\Quests;

use App\Actions\World\Creator\ResetQuestAsCreator;
use App\Models\World\Sessions\WorldSession;

class ResetQuestTool extends CreatorQuestTool
{
    public function __construct(
        WorldSession $session,
        private readonly ResetQuestAsCreator $resetQuestAsCreator,
    ) {
        parent::__construct($session);
    }

    public function name(): string
    {
        return 'reset_quest';
    }

    public function description(): string
    {
        return 'Clears the latest run of a quest back to how it starts, when the creator asks. Its log keeps everything that happened before.';
    }

    public function parameters(): array
    {
        return ['type' => 'object', 'properties' => ['quest' => $this->questParameter()], 'required' => ['quest']];
    }

    public function handle(array $arguments): array
    {
        $this->resetQuestAsCreator->handle($this->session, $this->quest($arguments));

        return ['status' => 'reset'];
    }
}
