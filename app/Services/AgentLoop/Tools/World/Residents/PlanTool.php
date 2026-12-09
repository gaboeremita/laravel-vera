<?php

namespace App\Services\AgentLoop\Tools\World\Residents;

use App\Services\AgentLoop\Tools\World\WorldTool;
use App\Services\AgentLoop\Tools\World\WorldToolbox;
use RuntimeException;

class PlanTool extends WorldTool
{
    private const STEP_ACTIONS = ['go_to', 'use', 'zone', 'pose', 'do', 'stay', 'swim_to_edge', 'wander'];

    private const OBJECT_STEP_ACTIONS = ['use', 'zone', 'swim_to_edge'];

    public function name(): string
    {
        return 'plan';
    }

    public function description(): string
    {
        if (! $this->toolbox->body->usesObjects()) {
            return 'Does something that takes several steps, in order, such as getting a drink of water: go_to the water bowl, then pose eating from it. Each step is go_to (target), pose (a pose of yours), do (anything else, described in a few words, such as sniffing around or scratching an ear; your narration carries it), wander (optionally a place as target; roam and explore for a while) or stay. Steps run one after another; if one fails, the rest stop and you decide again.';
        }

        return 'Does something that takes several steps, in order, such as getting a drink: go_to the bar, use the back bar to mix a drink, then use a stool to drink it. Each step is go_to (target), use (spot and activity), zone (activity of the place you are in by then), pose (a pose of yours), do (anything else, described in a few words, such as singing a song or making tea where you stand; your narration carries it) swim_to_edge (to the nearest side of the pool, while in the water), wander (optionally a place as target; roam and explore for a while) or stay. Steps run one after another; if one fails, the rest stop and you decide again.';
    }

    public function parameters(): array
    {
        return [
            'type' => 'object',
            'properties' => [
                'goal' => ['type' => 'string', 'description' => 'What the whole plan is for, in a few words.'],
                'steps' => [
                    'type' => 'array',
                    'minItems' => 1,
                    'items' => [
                        'type' => 'object',
                        'properties' => [
                            'action' => ['type' => 'string', 'enum' => $this->stepActions()],
                            'target' => ['type' => 'string', 'description' => 'For go_to, a place, thing or spot id, or "user" to go to the user; for wander, a place id.'],
                            'spot' => ['type' => 'string', 'description' => 'For use, the spot id.'],
                            'activity' => ['type' => 'string', 'description' => 'For use and zone, the activity id.'],
                            'pose' => ['type' => 'string', 'description' => 'For pose, one of your poses. For use, zone and do, optionally the pose of yours that fits the step, when an activity\'s own pose is named differently from yours. Your poses: '.($this->toolbox->poseNames === [] ? 'none' : implode(', ', $this->toolbox->poseNames)).'.'],
                            'description' => ['type' => 'string', 'description' => 'For do, what you do, in a few words.'],
                        ],
                        'required' => ['action'],
                    ],
                ],
            ],
            'required' => ['goal', 'steps'],
        ];
    }

    public function handle(array $arguments): array
    {
        $goal = trim((string) ($arguments['goal'] ?? ''));
        $steps = $arguments['steps'] ?? [];
        if ($goal === '' || ! is_array($steps) || $steps === []) {
            throw new RuntimeException('plan needs a goal and at least one step.');
        }

        $location = $this->toolbox->residentZoneChain;
        $normalized = [];
        foreach (array_values($steps) as $index => $step) {
            try {
                [$normalized[], $location] = $this->checkStep(is_array($step) ? $step : [], $location);
            } catch (RuntimeException $e) {
                throw new RuntimeException(sprintf('Step %d: %s Fix it and call plan again.', $index + 1, $e->getMessage()));
            }
        }

        $this->toolbox->choose(['verb' => 'plan', 'target' => mb_substr($goal, 0, 255), 'activity' => null, 'steps' => $normalized]);

        return ['status' => 'started', 'note' => sprintf('You start on your plan to %s: %d steps.', $goal, count($normalized))];
    }

    /**
     * @return array<int, string>
     */
    private function stepActions(): array
    {
        return $this->toolbox->body->usesObjects() ? self::STEP_ACTIONS : array_values(array_diff(self::STEP_ACTIONS, self::OBJECT_STEP_ACTIONS));
    }

    /**
     * @param  array<string, mixed>  $step
     * @param  array<int, array<string, mixed>>  $location  zones she will be in when this step starts
     * @return array{0: array{verb: string, target: ?string, activity: ?string, pose: ?string, description: ?string}, 1: array<int, array<string, mixed>>}
     */
    private function checkStep(array $step, array $location): array
    {
        $action = (string) ($step['action'] ?? '');
        $target = trim((string) ($step['target'] ?? ''));
        $activityId = trim((string) ($step['activity'] ?? ''));
        $pose = trim((string) ($step['pose'] ?? ''));
        $description = trim((string) ($step['description'] ?? ''));
        $normalized = ['verb' => $action, 'target' => null, 'activity' => null, 'pose' => null, 'description' => $description !== '' ? mb_substr($description, 0, 200) : null];
        if (! in_array($action, $this->stepActions(), true)) {
            throw new RuntimeException(sprintf('"%s" is not a step you can take; a step is one of %s.', $action, implode(', ', $this->stepActions())));
        }

        switch ($action) {
            case 'go_to':
                if ($this->toolbox->sameName(WorldToolbox::USER_TARGET, $target)) {
                    return [[...$normalized, 'target' => WorldToolbox::USER_TARGET], $location];
                }
                $place = $this->toolbox->findTarget($target);
                if ($place === null) {
                    throw new RuntimeException(sprintf('There is no place, thing or spot called "%s" here.', $target));
                }

                return [[...$normalized, 'target' => $place['id']], $this->toolbox->zoneChainOf($place['zoneId'] ?? $place['id'])];
            case 'use':
                $writtenSpot = trim((string) ($step['spot'] ?? ''));
                $spot = $this->toolbox->findSpot($writtenSpot);
                if ($spot === null) {
                    throw new RuntimeException(sprintf('There is no spot called "%s" here; a use step names it in spot.', $writtenSpot));
                }
                $activity = collect($spot['activities'])->first(fn (array $candidate) => $this->toolbox->sameName($candidate['id'], $activityId) || $this->toolbox->sameName($candidate['name'], $activityId));
                if ($activity === null) {
                    throw new RuntimeException(sprintf('"%s" cannot be done at %s. It offers: %s.', $activityId, $spot['id'], collect($spot['activities'])->pluck('id')->implode(', ')));
                }
                if (in_array($spot['id'], $this->toolbox->occupiedSpots, true)) {
                    throw new RuntimeException(sprintf('%s is taken by someone else right now. %s', $spot['id'], $this->toolbox->freeSpotsNote($spot['objectId'])));
                }
                $object = $this->toolbox->findObject($spot['objectId']);

                return [[...$normalized, 'target' => $spot['id'], 'activity' => $activity['id'], 'pose' => $this->toolbox->poseForActivity($activity, $pose)], $this->toolbox->zoneChainOf($object['zoneId'] ?? null)];
            case 'zone':
                $zones = $location !== [] ? $location : $this->toolbox->zones();
                $activity = collect($zones)->flatMap(fn (array $zone) => $zone['activities'])
                    ->first(fn (array $candidate) => $this->toolbox->sameName($candidate['id'], $activityId) || $this->toolbox->sameName($candidate['name'], $activityId));
                if ($activity === null) {
                    throw new RuntimeException(sprintf('"%s" is not something you can do in the place you will be in by then.', $activityId));
                }

                return [[...$normalized, 'activity' => $activity['id'], 'pose' => $this->toolbox->poseForActivity($activity, $pose)], $location];
            case 'pose':
                $name = collect($this->toolbox->poseNames)->first(fn (string $candidate) => $this->toolbox->sameName($candidate, $pose));
                if ($name === null) {
                    throw new RuntimeException(sprintf('You have no pose called "%s".', $pose));
                }

                return [[...$normalized, 'target' => $name], $location];
            case 'do':
                if ($normalized['description'] === null) {
                    throw new RuntimeException('A do step needs a description of what you do.');
                }

                return [[...$normalized, 'pose' => $this->toolbox->poseForActivity([], $pose, null)], $location];
            case 'stay':
            case 'swim_to_edge':
                return [$normalized, $location];
            case 'wander':
                if ($target === '') {
                    return [$normalized, $location];
                }
                $zone = $this->toolbox->findZone($target);
                if ($zone === null) {
                    throw new RuntimeException(sprintf('There is no place called "%s" here to wander around.', $target));
                }

                return [[...$normalized, 'target' => $zone['id']], $this->toolbox->zoneChainOf($zone['id'])];
            default:
                throw new RuntimeException(sprintf('"%s" is not a step you can take; use one of %s.', $action, implode(', ', self::STEP_ACTIONS)));
        }
    }
}
