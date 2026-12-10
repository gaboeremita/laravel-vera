<?php

namespace App\DTOs\World;

use App\Helpers\Points;

/**
 * The floors, zones, objects and passages of a region's 3D environment, and
 * which of them a point is in.
 */
class RegionLayout
{
    /** How far two people outside every zone can see each other, in meters. */
    private const SIGHT_DISTANCE = 10.0;

    /** @var array<int, array<string, mixed>> */
    public readonly array $floors;

    /** @var array<int, array<string, mixed>> */
    public readonly array $zones;

    /** @var array<int, array<string, mixed>> */
    public readonly array $objects;

    /** @var array<int, array<string, mixed>> */
    public readonly array $passages;

    /** @var array<string, array<string, mixed>> */
    private readonly array $zonesById;

    /**
     * @param  ?array{floors?: array<int, array<string, mixed>>, zones?: array<int, array<string, mixed>>, objects?: array<int, array<string, mixed>>, passages?: array<int, array<string, mixed>>}  $layout
     */
    public function __construct(?array $layout)
    {
        $this->floors = $layout['floors'] ?? [];
        $this->zones = $layout['zones'] ?? [];
        $this->objects = $layout['objects'] ?? [];
        $this->passages = $layout['passages'] ?? [];
        $this->zonesById = array_column($this->zones, null, 'id');
    }

    public function hasZones(): bool
    {
        return $this->zones !== [];
    }

    /**
     * @return ?array<string, mixed>
     */
    public function floor(?string $id): ?array
    {
        return collect($this->floors)->firstWhere('id', $id);
    }

    /**
     * @return ?array<string, mixed>
     */
    public function zone(?string $id): ?array
    {
        return $this->zonesById[$id ?? ''] ?? null;
    }

    /**
     * @return ?array<string, mixed>
     */
    public function object(?string $id): ?array
    {
        return collect($this->objects)->firstWhere('id', $id);
    }

    /**
     * The object a spot belongs to.
     *
     * @return ?array<string, mixed>
     */
    public function objectWithSpot(string $spotId): ?array
    {
        return collect($this->objects)->first(fn (array $object) => collect($object['spots'] ?? [])->contains('id', $spotId));
    }

    /**
     * The activities an object offers across its spots, by id.
     *
     * @return array<string, array<string, mixed>>
     */
    public function objectActivities(string $objectId): array
    {
        return collect($this->object($objectId)['spots'] ?? [])
            ->flatMap(fn (array $spot) => $spot['activities'])
            ->keyBy('id')
            ->all();
    }

    /**
     * @return ?array{id: string, name: string, position: array{x: float, y: float, z: float}, facing: float, radius: float, arrival: array{x: float, y: float, z: float}, zoneId: ?string}
     */
    public function passage(?string $id): ?array
    {
        return collect($this->passages)->firstWhere('id', $id);
    }

    /**
     * The zone and the zones around it, outermost first.
     *
     * @return array<int, array<string, mixed>>
     */
    public function zoneChain(?string $zoneId): array
    {
        $chain = [];
        while (($zone = $this->zone($zoneId)) !== null && ! isset($chain[$zoneId])) {
            $chain[$zoneId] = $zone;
            $zoneId = $zone['parentId'] ?? null;
        }

        return array_values(array_reverse($chain));
    }

    /**
     * The middle of the zone's outline at its floor.
     *
     * @param  array<string, mixed>  $zone
     * @return array{x: float, y: float, z: float}
     */
    public function zoneMiddle(array $zone): array
    {
        $outline = $zone['outline'];

        return [
            'x' => round(array_sum(array_column($outline, 0)) / count($outline), 6),
            'y' => (float) $zone['minY'],
            'z' => round(array_sum(array_column($outline, 1)) / count($outline), 6),
        ];
    }

    /**
     * The floor and zones a point is in; none when the point is unknown.
     *
     * @param  ?array{x: float, y: float, z: float}  $point
     * @return array{floor: ?array<string, mixed>, zone: ?array<string, mixed>, zoneChain: array<int, array<string, mixed>>}
     */
    public function locate(?array $point): array
    {
        $zone = $this->zoneAt($point);

        return [
            'floor' => $point === null ? null : $this->floorAt((float) $point['y']),
            'zone' => $zone,
            'zoneChain' => $this->zoneChain($zone['id'] ?? null),
        ];
    }

    /**
     * The innermost zone containing the point, judged by height range and
     * ground outline.
     *
     * @param  ?array{x: float, y: float, z: float}  $point
     * @return ?array<string, mixed>
     */
    public function zoneAt(?array $point): ?array
    {
        if ($point === null) {
            return null;
        }

        $floor = $this->floorAt((float) $point['y']);
        $best = null;
        $bestDepth = -1;

        foreach ($this->zones as $zone) {
            if ($point['y'] < $zone['minY'] || $point['y'] > $zone['maxY']) {
                continue;
            }
            if ($floor !== null && $zone['floorId'] !== null && $zone['floorId'] !== $floor['id']) {
                continue;
            }
            if (! $this->insideOutline($zone['outline'], (float) $point['x'], (float) $point['z'])) {
                continue;
            }

            $depth = count($this->zoneChain($zone['id']));
            if ($depth > $bestDepth) {
                $best = $zone;
                $bestDepth = $depth;
            }
        }

        return $best;
    }

    /**
     * Whether two people are in the same room and can see each other: the same
     * innermost zone, or, outside every zone, the same floor and within sight.
     * Someone whose position is unknown is in no one's room.
     *
     * @param  ?array{x: float, y: float, z: float}  $a
     * @param  ?array{x: float, y: float, z: float}  $b
     */
    public function sharesRoom(?array $a, ?array $b): bool
    {
        if ($a === null || $b === null) {
            return false;
        }

        $zoneA = $this->zoneAt($a);
        $zoneB = $this->zoneAt($b);

        if ($zoneA !== null || $zoneB !== null) {
            return $zoneA !== null && $zoneB !== null && $zoneA['id'] === $zoneB['id'];
        }

        return ($this->floorAt((float) $a['y'])['id'] ?? null) === ($this->floorAt((float) $b['y'])['id'] ?? null)
            && Points::distance($a, $b) <= self::SIGHT_DISTANCE;
    }

    /**
     * The residents in the same room as a point, by id.
     *
     * @param  ?array{x: float, y: float, z: float}  $point
     * @param  array<int|string, array{x: float, y: float, z: float}>  $residentPoints  where each resident is, by resident id
     * @return array<int, int>
     */
    public function residentIdsInRoom(?array $point, array $residentPoints): array
    {
        return collect($residentPoints)
            ->filter(fn (array $residentPoint) => $this->sharesRoom($point, $residentPoint))
            ->keys()
            ->map(fn (int|string $residentId) => (int) $residentId)
            ->values()
            ->all();
    }

    /**
     * @return ?array<string, mixed>
     */
    private function floorAt(float $y): ?array
    {
        return collect($this->floors)->first(fn (array $floor) => $y >= $floor['minY'] && $y < $floor['maxY']);
    }

    /**
     * @param  array<int, array{0: float, 1: float}>  $outline
     */
    private function insideOutline(array $outline, float $x, float $z): bool
    {
        $inside = false;
        $count = count($outline);

        for ($i = 0, $j = $count - 1; $i < $count; $j = $i++) {
            [$xi, $zi] = $outline[$i];
            [$xj, $zj] = $outline[$j];

            if ((($zi > $z) !== ($zj > $z)) && ($x < ($xj - $xi) * ($z - $zi) / ($zj - $zi) + $xi)) {
                $inside = ! $inside;
            }
        }

        return $inside;
    }
}
