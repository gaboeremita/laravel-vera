<?php

namespace App\Services\AgentLoop\Tools\World;

use App\Actions\World\Residents\ApplyResidentZoneAccess;
use App\Contracts\AgentTool;
use App\Enums\AssistantBody;
use App\Models\World\Regions\Region;
use App\Services\AgentLoop\Tools\World\Activities\ActivityGate;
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
use RuntimeException;

class WorldToolbox
{
    public const USER_TARGET = 'user';

    /**
     * Every action she chose this turn, in the order she chose them.
     *
     * @var array<int, array{verb: string, target: ?string, activity: ?string, line?: string, steps?: array<int, array<string, ?string>>}>
     */
    private array $chosenActions = [];

    private ?ActivityGate $activityGate = null;

    /**
     * @param  array<int, array<string, mixed>>  $residentZoneChain  the zone she stands in and the zones around it; empty when her position is unknown
     * @param  array<int, string>  $occupiedSpots  spot ids other residents are using
     * @param  array<string, array<int, string>>  $posePostures  the postures each of her poses exists in, by pose name
     * @param  ?array<string, int>  $companions  the other residents she can start talking to, resident id by name; null where she is already talking to someone
     * @param  bool  $userAvailable  whether the user is free to be talked to
     * @param  bool  $userInSight  whether the user is in the same room as her
     * @param  bool  $staysAtPost  whether she keeps to her post, with no tools that move her
     * @param  ?array{x: float, y: float, z: float}  $residentPoint  where she is; null when unknown
     * @param  ?Closure(): ?array{from: string, memory: string}  $recall  brings back one of her memories
     * @param  AssistantBody  $body  her body, which decides whether she uses objects, zone activities and water
     */
    public function __construct(
        public readonly Region $region,
        public readonly array $residentZoneChain = [],
        public readonly array $occupiedSpots = [],
        public readonly array $posePostures = [],
        public readonly ?array $companions = null,
        public readonly bool $userAvailable = true,
        public readonly bool $userInSight = true,
        public readonly bool $staysAtPost = false,
        public readonly ?array $residentPoint = null,
        private readonly ?Closure $recall = null,
        public readonly AssistantBody $body = AssistantBody::Humanoid,
    ) {
        $this->poseNames = array_keys($posePostures);
    }

    /**
     * @var array<int, string>
     */
    public readonly array $poseNames;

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
            if ($this->spots() !== []) {
                $tools[] = new UseTool($this);
            }

            if ($this->zoneActivityIds() !== []) {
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
     * Her tools when she decides on her own what to do next: the world tools,
     * plus thinking and remembering where she is.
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
     * Adds an action to the ones she chose this turn; they run one after another.
     *
     * @param  array{verb: string, target: ?string, activity: ?string, line?: string, steps?: array<int, array<string, ?string>>}  $action
     */
    public function choose(array $action): void
    {
        $this->chosenActions[] = $action;
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function zones(): array
    {
        return $this->region->layout['zones'] ?? [];
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function objects(): array
    {
        return $this->region->layout['objects'] ?? [];
    }

    /**
     * @return array<int, string>
     */
    public function targetIds(): array
    {
        return collect($this->zones())->merge($this->objects())->merge($this->spots())->pluck('id')->all();
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function spots(): array
    {
        return collect($this->objects())
            ->flatMap(fn (array $object) => collect($object['spots'])->map(fn (array $spot) => [...$spot, 'objectId' => $object['id'], 'objectName' => $object['name']]))
            ->map(fn (array $spot) => $this->activityGate === null ? $spot : [...$spot, 'activities' => collect($spot['activities'])->filter(fn (array $activity) => $this->activityGate->canUse($spot['objectId'], $activity['id']))->values()->all()])
            ->filter(fn (array $spot) => $spot['activities'] !== [])
            ->values()
            ->all();
    }

    /**
     * Applies activity terms to her: activities she cannot afford are left out,
     * and using one pays its cost and takes what it gives.
     */
    public function withActivityGate(ActivityGate $activityGate): static
    {
        $this->activityGate = $activityGate;

        return $this;
    }

    public function activityGate(): ?ActivityGate
    {
        return $this->activityGate;
    }

    /**
     * @return array<int, string>
     */
    public function zoneActivityIds(): array
    {
        return collect($this->zones())->flatMap(fn (array $zone) => collect($zone['activities'])->pluck('id'))->unique()->values()->all();
    }

    /**
     * The pose she plays for an activity: the one she chose from her own
     * library, else the activity's own pose when she has one by that name.
     * It must have a version for the activity's posture, since an activity
     * never stands her up; a chosen pose without one gives way to the
     * activity's own pose. A null posture accepts any of her poses.
     *
     * @param  array<string, mixed>  $activity
     */
    public function poseForActivity(array $activity, string $chosen, ?string $posture = 'activity'): ?string
    {
        $posture = $this->postureFor($activity, $posture);

        if ($chosen !== '') {
            $pose = collect($this->poseNames)->first(fn (string $name) => $this->sameName($name, $chosen));
            if ($pose === null) {
                throw new RuntimeException(sprintf('You have no pose called "%s". Your poses: %s.', $chosen, implode(', ', $this->poseNames)));
            }
            if ($this->poseFits($pose, $posture)) {
                return $pose;
            }
        }

        $own = $activity['pose'] ?? null;

        return $own === null ? null : collect($this->poseNames)->first(fn (string $name) => $this->sameName($name, $own) && $this->poseFits($name, $posture));
    }

    /**
     * What to tell her when the pose she chose has no version for the
     * activity's posture and the activity's own pose plays instead.
     *
     * @param  array<string, mixed>  $activity
     */
    public function unfittingPoseNote(array $activity, string $chosen, ?string $posture = 'activity'): ?string
    {
        $posture = $this->postureFor($activity, $posture);
        $pose = $chosen === '' ? null : collect($this->poseNames)->first(fn (string $name) => $this->sameName($name, $chosen));
        if ($pose === null || $this->poseFits($pose, $posture)) {
            return null;
        }

        $fitting = collect($this->poseNames)->filter(fn (string $name) => $this->poseFits($name, $posture))->reject(fn (string $name) => $name === 'default');

        return sprintf(
            'Your pose "%s" has no %s version, so the activity\'s own pose plays.%s',
            $pose,
            $posture,
            $fitting->isEmpty() ? '' : ' Your '.$posture.' poses: '.$fitting->implode(', ').'.',
        );
    }

    /**
     * @param  array<string, mixed>  $activity
     */
    private function postureFor(array $activity, ?string $posture): ?string
    {
        return $posture === 'activity' ? ($activity['posture'] ?? 'standing') : $posture;
    }

    private function poseFits(string $name, ?string $posture): bool
    {
        return $posture === null || in_array($posture, $this->posePostures[$name] ?? [], true);
    }

    /**
     * @return array<string, mixed>
     */
    public function poseParameter(): array
    {
        $parameter = ['type' => 'string', 'description' => 'The pose of yours that fits this activity best, when its own pose is named differently from yours. It must be a pose you have in the posture the activity puts you in (a sitting pose for sitting down). Leave it out to use the activity\'s own pose.'];

        return $this->poseNames === [] ? $parameter : [...$parameter, 'enum' => $this->poseNames];
    }

    public function findSpot(string $written): ?array
    {
        return collect($this->spots())->first(fn (array $spot) => $this->sameName($spot['id'], $written));
    }

    /**
     * Which spots on a thing are free, for when the one she picked is taken.
     */
    public function freeSpotsNote(string $objectId): string
    {
        $free = collect($this->spots())
            ->where('objectId', $objectId)
            ->reject(fn (array $spot) => in_array($spot['id'], $this->occupiedSpots, true))
            ->pluck('id');

        return $free->isEmpty() ? 'Every spot there is taken; choose a spot somewhere else.' : 'Free spots there: '.$free->implode(', ').'.';
    }

    /**
     * The zones a place or thing is in, from the innermost out.
     *
     * @return array<int, array<string, mixed>>
     */
    public function zoneChainOf(?string $zoneId): array
    {
        $chain = [];
        while ($zoneId !== null && ($zone = collect($this->zones())->firstWhere('id', $zoneId)) !== null) {
            $chain[] = $zone;
            $zoneId = $zone['parentId'];
        }

        return $chain;
    }

    public function findZone(string $written): ?array
    {
        return collect($this->zones())->first(fn (array $zone) => $this->sameName($zone['id'], $written) || $this->sameName($zone['name'], $written));
    }

    /**
     * The place or thing she walks to for an id she wrote; a spot takes her
     * to the thing it belongs to.
     *
     * @return ?array<string, mixed>
     */
    public function findTarget(string $written): ?array
    {
        return $this->findZone($written) ?? $this->findObject($written) ?? $this->findObject($this->findSpot($written)['objectId'] ?? '');
    }

    /**
     * How far a point is from her, in meters; null when her position is unknown.
     *
     * @param  array{x: float, y: float, z: float}  $point
     */
    public function distanceTo(array $point): ?float
    {
        if ($this->residentPoint === null) {
            return null;
        }

        return sqrt(($point['x'] - $this->residentPoint['x']) ** 2 + ($point['y'] - $this->residentPoint['y']) ** 2 + ($point['z'] - $this->residentPoint['z']) ** 2);
    }

    public function findObject(string $written): ?array
    {
        return collect($this->objects())->first(fn (array $object) => $this->sameName($object['id'], $written) || $this->sameName($object['name'], $written));
    }

    public function floorName(?string $floorId): ?string
    {
        return collect($this->region->layout['floors'] ?? [])->firstWhere('id', $floorId)['name'] ?? null;
    }

    /**
     * Whether she may enter a place on her own; null when anyone may.
     *
     * @param  array<string, mixed>  $zone
     */
    public function accessNote(array $zone): ?string
    {
        return app(ApplyResidentZoneAccess::class)->note($zone);
    }

    /**
     * @return array{name: string, id: string}|null
     */
    public function placeReference(?string $zoneId): ?array
    {
        $zone = collect($this->zones())->firstWhere('id', $zoneId);

        return $zone !== null ? ['name' => $zone['name'], 'id' => $zone['id']] : null;
    }

    /**
     * Models write ids loosely ("pool_terrace", "Pool Terrace"), so ids and
     * names compare case-insensitively with underscores and spaces as hyphens.
     */
    public function sameName(string $known, string $written): bool
    {
        return $this->normalize($known) === $this->normalize($written);
    }

    public function normalize(string $value): string
    {
        return trim(preg_replace('/[\s_-]+/u', '-', mb_strtolower($value)), '-');
    }
}
