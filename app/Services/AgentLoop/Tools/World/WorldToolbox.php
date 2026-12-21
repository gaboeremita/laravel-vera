<?php

namespace App\Services\AgentLoop\Tools\World;

use App\Contracts\AgentTool;
use App\Enums\AssistantBody;
use App\Services\AgentLoop\Tools\World\Activities\UseTool;
use App\Services\AgentLoop\Tools\World\Navigation\DescribeTool;
use App\Services\AgentLoop\Tools\World\Navigation\FollowTool;
use App\Services\AgentLoop\Tools\World\Navigation\GoToTool;
use App\Services\AgentLoop\Tools\World\Navigation\StopTool;
use App\Services\AgentLoop\Tools\World\Navigation\SwimToEdgeTool;
use App\Services\AgentLoop\Tools\World\Navigation\WanderTool;
use App\Services\AgentLoop\Tools\World\Navigation\WhatIsInTool;
use App\Services\AgentLoop\Tools\World\Navigation\WhereCanITool;
use App\Services\AgentLoop\Tools\World\Navigation\ZoneTool;
use App\Services\AgentLoop\Tools\World\Residents\PlanTool;
use App\Services\AgentLoop\Tools\World\Residents\RememberTool;
use App\Services\AgentLoop\Tools\World\Residents\TalkToTool;
use App\Services\AgentLoop\Tools\World\Residents\ThinkTool;
use Closure;

/**
 * The world tools a resident has this turn, and what they chose to do with them.
 */
class WorldToolbox
{
    public const USER_TARGET = 'user';

    /**
     * Every action they chose this turn, in the order they chose them.
     *
     * @var array<int, array{verb: string, target: ?string, activity: ?string, line?: string, steps?: array<int, array<string, ?string>>}>
     */
    private array $chosenActions = [];

    /**
     * @param  ?array<string, int>  $companions  the other residents they can start talking to, resident id by name; null where they are already talking to someone
     * @param  bool  $userAvailable  whether the user is free to be talked to
     * @param  bool  $userInSight  whether the user is in the same room as them
     * @param  bool  $staysAtPost  whether they keep to their post, with no tools that move them
     * @param  ?Closure(): ?array{from: string, memory: string}  $recall  brings back one of their memories
     * @param  ?list<string>  $picked  the names of the tools the user picked for them, which limit the steps of a plan; null for every tool
     * @param  AssistantBody  $body  their body, which decides whether they use objects, zone activities and water
     */
    public function __construct(
        public readonly WorldPlaces $places,
        public readonly ResidentPoses $poses = new ResidentPoses,
        public readonly AssistantBody $body = AssistantBody::Humanoid,
        public readonly ?array $companions = null,
        public readonly bool $userAvailable = true,
        public readonly bool $userInSight = true,
        private readonly bool $staysAtPost = false,
        private readonly ?Closure $recall = null,
        private readonly ?array $picked = null,
    ) {}

    public function allows(string $toolName): bool
    {
        return $this->picked === null || in_array($toolName, $this->picked, true);
    }

    /**
     * @return AgentTool[]
     */
    public function tools(): array
    {
        $tools = [
            new WhereCanITool($this),
            new WhatIsInTool($this),
            new DescribeTool($this),
        ];

        if ($this->staysAtPost) {
            return $tools;
        }

        $tools = [
            ...$tools,
            new GoToTool($this),
            new FollowTool($this),
            new StopTool($this),
        ];

        if ($this->body->usesObjects()) {
            if ($this->places->spots() !== []) {
                $tools[] = new UseTool($this);
            }

            if ($this->places->zoneActivityIds() !== []) {
                $tools[] = new ZoneTool($this);
            }

            $tools[] = new SwimToEdgeTool($this);
        }

        $tools[] = new WanderTool($this);
        $tools[] = new PlanTool($this);

        if ($this->companions !== null && ($this->companions !== [] || ($this->userAvailable && $this->userInSight))) {
            $tools[] = new TalkToTool($this);
        }

        return $tools;
    }

    /**
     * Their tools when they decide on their own what to do next: the world
     * tools, plus thinking and remembering where they are.
     *
     * @return AgentTool[]
     */
    public function idleTools(): array
    {
        return [...$this->tools(), new ThinkTool($this), new RememberTool($this)];
    }

    /**
     * @return ?array{from: string, memory: string}
     */
    public function recallMemory(): ?array
    {
        return $this->recall !== null ? ($this->recall)() : null;
    }

    /**
     * @return ?array{verb: string, target: ?string, activity: ?string, line?: string, steps?: array<int, array<string, ?string>>}
     */
    public function chosenAction(): ?array
    {
        if (count($this->chosenActions) <= 1) {
            return $this->chosenActions[0] ?? null;
        }

        $steps = collect($this->chosenActions)
            ->flatMap(fn (array $action) => $action['verb'] === 'plan' ? $action['steps'] : [[...$action, 'pose' => $action['pose'] ?? null, 'description' => null]])
            ->values()
            ->all();
        $goal = collect($this->chosenActions)->firstWhere('verb', 'plan')['target'] ?? null;

        return ['verb' => 'plan', 'target' => $goal, 'activity' => null, 'steps' => $steps];
    }

    /**
     * Adds an action to the ones they chose this turn; they run one after another.
     *
     * @param  array{verb: string, target: ?string, activity: ?string, line?: string, steps?: array<int, array<string, ?string>>}  $action
     */
    public function choose(array $action): void
    {
        $this->chosenActions[] = $action;
    }
}
