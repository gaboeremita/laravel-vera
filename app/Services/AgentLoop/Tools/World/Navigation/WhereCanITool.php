<?php

namespace App\Services\AgentLoop\Tools\World\Navigation;

use App\Helpers\Names;
use App\Services\AgentLoop\Tools\World\WorldTool;

class WhereCanITool extends WorldTool
{
    public function name(): string
    {
        return 'where_can_i';
    }

    public function description(): string
    {
        return 'Finds every place in this world where you can do something, such as swim, sit or play music. Returns each place with the thing, spot and activity id to use there, nearest to you first, with how many meters away it is.';
    }

    public function parameters(): array
    {
        return [
            'type' => 'object',
            'properties' => [
                'activity' => ['type' => 'string', 'description' => 'A few words describing what you want to do.'],
            ],
            'required' => ['activity'],
        ];
    }

    public function handle(array $arguments): array
    {
        $words = $this->words((string) ($arguments['activity'] ?? ''));
        if ($words === []) {
            throw new \RuntimeException('where_can_i needs an activity to look for.');
        }

        $matches = fn (array $activity) => array_intersect($words, [...$this->words($activity['id']), ...$this->words($activity['name'])]) !== [];
        $results = [];

        foreach ($this->toolbox->places->zones() as $zone) {
            foreach (array_filter($zone['activities'], $matches) as $activity) {
                $results[] = [
                    'point' => $zone['entry'],
                    'place' => $zone['name'],
                    'placeId' => $zone['id'],
                    'floor' => $this->toolbox->places->floorName($zone['floorId']),
                    'activity' => $activity['name'],
                    'activityId' => $activity['id'],
                ];
            }
        }

        foreach ($this->toolbox->places->objects() as $object) {
            $place = $this->toolbox->places->zoneReference($object['zoneId']);
            foreach ($object['spots'] as $spot) {
                foreach (array_filter($spot['activities'], $matches) as $activity) {
                    $results[] = [
                        'point' => $spot['position'],
                        'place' => $place['name'] ?? null,
                        'placeId' => $place['id'] ?? null,
                        'thing' => $object['name'],
                        'thingId' => $object['id'],
                        'spotId' => $spot['id'],
                        'activity' => $activity['name'],
                        'activityId' => $activity['id'],
                        'posture' => $activity['posture'],
                    ];
                }
            }
        }

        $matches = collect($results)
            ->map(function (array $result): array {
                $distance = $this->toolbox->places->distanceTo($result['point']);
                unset($result['point']);

                return [...$result, 'metersAway' => $distance === null ? null : (int) round($distance)];
            })
            ->sortBy(fn (array $result) => $result['metersAway'] ?? PHP_INT_MAX)
            ->values()
            ->all();

        return ['matches' => $matches];
    }

    /**
     * @return array<int, string>
     */
    private function words(string $value): array
    {
        return array_values(array_filter(explode('-', Names::normalize($value))));
    }
}
