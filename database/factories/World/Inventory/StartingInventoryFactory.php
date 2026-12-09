<?php

namespace Database\Factories\World\Inventory;

use App\Enums\World\InventoryHolder;
use App\Models\World\Inventory\StartingInventory;
use App\Models\World\World;
use App\Models\World\Residents\WorldResident;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<StartingInventory>
 */
class StartingInventoryFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'world_id' => World::factory(),
            'holder' => InventoryHolder::Player,
            'credits' => 0,
        ];
    }

    public function forPlayer(): static
    {
        return $this->state(fn () => ['holder' => InventoryHolder::Player]);
    }

    public function forResident(WorldResident $resident): static
    {
        return $this->state(fn () => ['holder' => InventoryHolder::Resident, 'world_id' => $resident->world_id, 'world_resident_id' => $resident->id, 'credits' => null]);
    }

    public function forObject(int $regionId, string $objectId): static
    {
        return $this->state(fn () => ['holder' => InventoryHolder::Object, 'region_id' => $regionId, 'object_id' => $objectId]);
    }

    public function unlimited(): static
    {
        return $this->state(fn () => ['credits' => null]);
    }
}
