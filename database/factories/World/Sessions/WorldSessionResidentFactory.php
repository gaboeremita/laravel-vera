<?php

namespace Database\Factories\World\Sessions;

use App\Models\World\Residents\WorldResident;
use App\Models\World\Sessions\WorldSession;
use App\Models\World\Sessions\WorldSessionResident;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<WorldSessionResident>
 */
class WorldSessionResidentFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'world_session_id' => WorldSession::factory(),
            'world_resident_id' => WorldResident::factory(),
            'region_id' => fn (array $attributes) => WorldResident::findOrFail($attributes['world_resident_id'])->region_id,
            'position' => ['x' => 0, 'y' => 0, 'z' => 0],
            'rotation' => ['y' => 0],
        ];
    }
}
