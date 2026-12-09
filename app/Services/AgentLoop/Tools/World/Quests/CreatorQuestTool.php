<?php

namespace App\Services\AgentLoop\Tools\World\Quests;

use App\Actions\World\Quests\BroadcastQuestRuns;
use App\Contracts\AgentTool;
use App\Models\World\Quests\Quest;
use App\Models\World\Sessions\WorldSession;
use App\Models\World\Quests\WorldSessionQuest;
use Illuminate\Support\Collection;
use RuntimeException;

/**
 * A quest tool the creator directs through a character. Every change it makes
 * is logged as the creator's, so endings know it didn't happen in the story.
 */
abstract class CreatorQuestTool implements AgentTool
{
    public function __construct(protected readonly WorldSession $session) {}

    /**
     * @return array<string, mixed>
     */
    protected function questParameter(): array
    {
        return ['type' => 'string', 'enum' => $this->quests()->keys()->values()->all(), 'description' => 'The quest, by title.'];
    }

    /**
     * @return Collection<string, Quest>
     */
    protected function quests(): Collection
    {
        return $this->session->worldUser->world->quests()->orderBy('title')->get()->keyBy('title');
    }

    /**
     * @param  array<string, mixed>  $arguments
     */
    protected function quest(array $arguments): Quest
    {
        return $this->quests()->get(trim((string) ($arguments['quest'] ?? ''))) ?? throw new RuntimeException('There is no quest with that title.');
    }

    protected function latestRun(Quest $quest): ?WorldSessionQuest
    {
        return $this->session->latestRunOf($quest);
    }

    protected function broadcast(WorldSessionQuest $run): void
    {
        app(BroadcastQuestRuns::class)->handle($this->session->id, [$run->fresh('quest')]);
    }

    public function timeoutSeconds(): int
    {
        return config('agent.tool_timeout');
    }

    public function retryAttempts(): int
    {
        return 1;
    }
}
