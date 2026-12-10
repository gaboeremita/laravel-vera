<?php

namespace App\Services\AgentLoop\Tools\World\Quests;

use App\Actions\World\Creator\EndQuestAsCreator;
use App\Enums\World\QuestStatus;
use App\Models\World\Sessions\WorldSession;

class EndQuestTool extends CreatorQuestTool
{
    public function __construct(
        WorldSession $session,
        private readonly EndQuestAsCreator $endQuestAsCreator,
    ) {
        parent::__construct($session);
    }

    public function name(): string
    {
        return 'end_quest';
    }

    public function description(): string
    {
        return 'Completes or fails a quest in progress, when the creator asks. Its ending is then written.';
    }

    public function parameters(): array
    {
        return [
            'type' => 'object',
            'properties' => ['quest' => $this->questParameter(), 'outcome' => ['type' => 'string', 'enum' => ['completed', 'failed']]],
            'required' => ['quest', 'outcome'],
        ];
    }

    public function handle(array $arguments): array
    {
        $this->endQuestAsCreator->handle($this->session, $this->quest($arguments), ($arguments['outcome'] ?? '') === 'failed' ? QuestStatus::Failed : QuestStatus::Completed);

        return ['status' => 'ended'];
    }
}
