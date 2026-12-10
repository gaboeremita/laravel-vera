<?php

namespace App\Services\AgentLoop\Tools\World;

use App\DTOs\World\RegionLayout;
use App\Helpers\Names;
use App\Helpers\Points;
use App\Models\World\Regions\Region;
use App\Services\AgentLoop\Tools\World\Activities\ActivityGate;
use RuntimeException;

/**
 * The places, things and spots of the region a resident is in, found by the
 * ids and names their model writes.
 */
class WorldPlaces
{
    private readonly RegionLayout $layout;

    /**
     * @param  Region  $region  the region as the resident knows it
     * @param  ?array{x: float, y: float, z: float}  $residentPoint  where they are; null when unknown
     * @param  array<int, string>  $occupiedSpots  spot ids other residents are using
     * @param  ?ActivityGate  $activityGate  leaves out the activities that aren't theirs to use; null when all are
     */
    public function __construct(
        Region $region,
        private readonly ?array $residentPoint = null,
        private readonly array $occupiedSpots = [],
        public readonly ?ActivityGate $activityGate = null,
    ) {
        $this->layout = $region->regionLayout();
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function zones(): array
    {
        return $this->layout->zones;
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function objects(): array
    {
        return $this->layout->objects;
    }

    /**
     * The spots with something for them to do, each with the thing it is on.
     *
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
     * @return array<int, string>
     */
    public function targetIds(): array
    {
        return collect($this->zones())->merge($this->objects())->merge($this->spots())->pluck('id')->all();
    }

    /**
     * @return array<int, string>
     */
    public function zoneActivityIds(): array
    {
        return collect($this->zones())->flatMap(fn (array $zone) => collect($zone['activities'])->pluck('id'))->unique()->values()->all();
    }

    public function findZone(string $written): ?array
    {
        return $this->find($this->zones(), $written);
    }

    public function findObject(string $written): ?array
    {
        return $this->find($this->objects(), $written);
    }

    public function findSpot(string $written): ?array
    {
        return collect($this->spots())->first(fn (array $spot) => Names::same($spot['id'], $written));
    }

    /**
     * The place or thing they walk to for an id they wrote; a spot takes them
     * to the thing it belongs to.
     *
     * @return ?array<string, mixed>
     */
    public function findTarget(string $written): ?array
    {
        return $this->findZone($written) ?? $this->findObject($written) ?? $this->findObject($this->findSpot($written)['objectId'] ?? '');
    }

    /**
     * The activity they want to do at a spot.
     *
     * @param  array<string, mixed>  $spot
     * @return array<string, mixed>
     *
     * @throws RuntimeException when the spot doesn't offer it, or someone else is there
     */
    public function activityAtSpot(array $spot, string $written): array
    {
        $activity = $this->find($spot['activities'], $written)
            ?? throw new RuntimeException(sprintf('"%s" cannot be done at %s. It offers: %s.', $written, $spot['id'], collect($spot['activities'])->pluck('id')->implode(', ')));

        if ($this->isOccupied($spot)) {
            throw new RuntimeException(sprintf('%s is taken by someone else right now. %s', $spot['id'], $this->freeSpotsNote($spot['objectId'])));
        }

        return $activity;
    }

    /**
     * An activity the zones themselves offer.
     *
     * @param  array<int, array<string, mixed>>  $zones
     * @return ?array<string, mixed>
     */
    public function activityInZones(array $zones, string $written): ?array
    {
        return $this->find(array_merge(...array_column($zones, 'activities')), $written);
    }

    /**
     * The zones they stand in, outermost first; empty when their position is unknown.
     *
     * @return array<int, array<string, mixed>>
     */
    public function residentZones(): array
    {
        return $this->layout->locate($this->residentPoint)['zoneChain'];
    }

    /**
     * The zone and the zones around it, outermost first.
     *
     * @return array<int, array<string, mixed>>
     */
    public function zoneChain(?string $zoneId): array
    {
        return $this->layout->zoneChain($zoneId);
    }

    public function floorName(?string $floorId): ?string
    {
        return $this->layout->floor($floorId)['name'] ?? null;
    }

    /**
     * @return array{name: string, id: string}|null
     */
    public function zoneReference(?string $zoneId): ?array
    {
        $zone = $this->layout->zone($zoneId);

        return $zone !== null ? ['name' => $zone['name'], 'id' => $zone['id']] : null;
    }

    /**
     * How far a point is from them, in meters; null when their position is unknown.
     *
     * @param  array{x: float, y: float, z: float}  $point
     */
    public function distanceTo(array $point): ?float
    {
        return $this->residentPoint === null ? null : Points::distance($point, $this->residentPoint);
    }

    /**
     * @param  array<int, array<string, mixed>>  $candidates  each with an id and a name
     * @return ?array<string, mixed>
     */
    private function find(array $candidates, string $written): ?array
    {
        return collect($candidates)->first(fn (array $candidate) => Names::same($candidate['id'], $written) || Names::same($candidate['name'], $written));
    }

    /**
     * @param  array<string, mixed>  $spot
     */
    private function isOccupied(array $spot): bool
    {
        return in_array($spot['id'], $this->occupiedSpots, true);
    }

    /**
     * Which spots on a thing are free, for when the one they picked is taken.
     */
    private function freeSpotsNote(string $objectId): string
    {
        $free = collect($this->spots())
            ->where('objectId', $objectId)
            ->reject(fn (array $spot) => $this->isOccupied($spot))
            ->pluck('id');

        return $free->isEmpty() ? 'Every spot there is taken; choose a spot somewhere else.' : 'Free spots there: '.$free->implode(', ').'.';
    }
}
