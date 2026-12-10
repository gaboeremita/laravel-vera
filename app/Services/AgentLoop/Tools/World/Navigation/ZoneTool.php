<?php

namespace App\Services\AgentLoop\Tools\World\Navigation;

use App\Services\AgentLoop\Tools\World\WorldTool;

class ZoneTool extends WorldTool
{
    public function name(): string
    {
        return 'zone';
    }

    public function description(): string
    {
        return 'Does an activity the place you are in offers, right where you stand, such as swimming in the pool. To do an activity somewhere else, go_to that place first.';
    }

    public function parameters(): array
    {
        return [
            'type' => 'object',
            'properties' => [
                'activity' => ['type' => 'string', 'enum' => $this->toolbox->places->zoneActivityIds(), 'description' => 'The id of an activity the place you are in offers.'],
                'pose' => $this->toolbox->poses->parameter(),
            ],
            'required' => ['activity'],
        ];
    }

    public function handle(array $arguments): array
    {
        $written = (string) ($arguments['activity'] ?? '');
        $zones = $this->toolbox->places->residentZones() ?: $this->toolbox->places->zones();

        $activity = $this->toolbox->places->activityInZones($zones, $written);

        if ($activity === null) {
            $offered = collect($zones)->flatMap(fn (array $zone) => collect($zone['activities'])->pluck('id'));

            throw new \RuntimeException(sprintf(
                '"%s" is not something you can do where you are. %s',
                $written,
                $offered->isEmpty() ? 'This place offers no activities; where_can_i finds places that do.' : 'Here you can: '.$offered->implode(', ').'.',
            ));
        }

        $chosenPose = trim((string) ($arguments['pose'] ?? ''));
        $pose = $this->toolbox->poses->forActivity($activity, $chosenPose);
        $poseNote = $this->toolbox->poses->unfittingNote($activity, $chosenPose);
        $this->toolbox->choose(['verb' => 'zone', 'target' => null, 'activity' => $activity['id'], 'pose' => $pose]);

        return ['status' => 'started', 'note' => "You start to {$activity['name']}.".($poseNote !== null ? " {$poseNote}" : '')];
    }
}
