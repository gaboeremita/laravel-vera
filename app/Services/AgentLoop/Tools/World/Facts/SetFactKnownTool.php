<?php

namespace App\Services\AgentLoop\Tools\World\Facts;

use App\Actions\World\Creator\SetFactKnown;
use App\Contracts\AgentTool;
use App\Models\World\Facts\Fact;
use App\Models\World\Facts\KnownFact;
use App\Models\World\Sessions\WorldSession;
use Illuminate\Support\Collection;
use RuntimeException;

/**
 * Creator mode's control over what the player knows.
 */
class SetFactKnownTool implements AgentTool
{
    /** @var array<int, KnownFact> facts that became known this turn */
    public array $learned = [];

    /** @var ?Collection<int, Fact> */
    private ?Collection $facts = null;

    public function __construct(private readonly WorldSession $session) {}

    public function name(): string
    {
        return 'set_fact_known';
    }

    public function description(): string
    {
        return 'Makes the user know a secret of this world, or forget it, as the creator directs.';
    }

    public function parameters(): array
    {
        return [
            'type' => 'object',
            'properties' => [
                'fact' => ['type' => 'string', 'enum' => $this->facts()->map(fn (Fact $fact) => $fact->label())->values()->all(), 'description' => 'Whose secret, and what it is about.'],
                'known' => ['type' => 'boolean', 'description' => 'True to make the user know it, false to make them forget it.'],
            ],
            'required' => ['fact', 'known'],
        ];
    }

    public function handle(array $arguments): array
    {
        $wanted = mb_strtolower(trim((string) ($arguments['fact'] ?? '')));
        $fact = $this->facts()->first(fn (Fact $candidate) => mb_strtolower($candidate->label()) === $wanted)
            ?? throw new RuntimeException(sprintf('There is no secret called "%s" in this world.', $arguments['fact'] ?? ''));
        $known = (bool) ($arguments['known'] ?? true);
        $learned = app(SetFactKnown::class)->handle($this->session, $fact, $known);

        if (! $known) {
            return ['status' => 'forgotten', 'note' => "The user no longer knows about {$fact->topic}."];
        }
        if ($learned !== null) {
            $this->learned[] = $learned;
        }

        return ['status' => 'known', 'note' => "The user now knows about {$fact->topic}."];
    }

    public function timeoutSeconds(): int
    {
        return config('agent.tool_timeout');
    }

    public function retryAttempts(): int
    {
        return 1;
    }

    /**
     * @return Collection<int, Fact>
     */
    private function facts(): Collection
    {
        $worldId = $this->session->worldUser->world_id;

        return $this->facts ??= Fact::with('holder.assistant')->whereHas('holder', fn ($query) => $query->where('world_id', $worldId))->orderBy('topic')->get();
    }
}
