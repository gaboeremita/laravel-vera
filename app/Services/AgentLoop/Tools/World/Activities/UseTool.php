<?php

namespace App\Services\AgentLoop\Tools\World\Activities;

use App\Services\AgentLoop\Tools\World\WorldTool;

class UseTool extends WorldTool
{
    public function name(): string
    {
        return 'use';
    }

    public function description(): string
    {
        return 'Walks you to a spot on a thing, such as a stool or a lounger, and does an activity there, taking the posture it needs. You stay there until you go somewhere else. where_can_i and what_is_in tell you which activities each spot offers.';
    }

    public function parameters(): array
    {
        return [
            'type' => 'object',
            'properties' => [
                'spot' => ['type' => 'string', 'enum' => collect($this->toolbox->spots())->pluck('id')->all(), 'description' => 'The id of the spot.'],
                'activity' => [
                    'type' => 'string',
                    'enum' => collect($this->toolbox->spots())->flatMap(fn (array $spot) => collect($spot['activities'])->pluck('id'))->unique()->values()->all(),
                    'description' => 'The id of an activity that spot offers.',
                ],
                'pose' => $this->toolbox->poseParameter(),
            ],
            'required' => ['spot', 'activity'],
        ];
    }

    public function handle(array $arguments): array
    {
        $writtenSpot = (string) ($arguments['spot'] ?? '');
        $writtenActivity = (string) ($arguments['activity'] ?? '');

        $spot = $this->toolbox->findSpot($writtenSpot);
        if ($spot === null) {
            throw new \RuntimeException(sprintf('There is no spot called "%s" here. Use one of the spot ids from the use tool.', $writtenSpot));
        }

        $activity = collect($spot['activities'])->first(fn (array $candidate) => $this->toolbox->sameName($candidate['id'], $writtenActivity) || $this->toolbox->sameName($candidate['name'], $writtenActivity));
        if ($activity === null) {
            throw new \RuntimeException(sprintf(
                '"%s" cannot be done at %s. It offers: %s.',
                $writtenActivity,
                $spot['id'],
                collect($spot['activities'])->pluck('id')->implode(', '),
            ));
        }

        if (in_array($spot['id'], $this->toolbox->occupiedSpots, true)) {
            throw new \RuntimeException(sprintf('%s is taken by someone else right now. %s', $spot['id'], $this->toolbox->freeSpotsNote($spot['objectId'])));
        }

        $chosenPose = trim((string) ($arguments['pose'] ?? ''));
        $pose = $this->toolbox->poseForActivity($activity, $chosenPose);
        $poseNote = $this->toolbox->unfittingPoseNote($activity, $chosenPose);
        $outcome = $this->toolbox->activityGate()?->use($spot['objectId'], $activity['id']);
        if ($outcome !== null && ! $outcome['allowed']) {
            throw new \RuntimeException($outcome['reason'] ?? $outcome['narration'] ?? 'That does not work right now.');
        }
        $this->toolbox->choose(['verb' => 'use', 'target' => $spot['id'], 'activity' => $activity['id'], 'pose' => $pose]);

        $narration = $outcome['narration'] ?? null;

        return ['status' => 'started', 'note' => "You are heading to the {$spot['objectName']} to {$activity['name']}.".($narration !== null ? " {$narration}" : '').($poseNote !== null ? " {$poseNote}" : '')];
    }
}
