<?php

namespace Database\Factories\World\Residents;

use App\Enums\World\WorldResidentBehavior;
use App\Models\Assistants\Assistant;
use App\Models\World\Regions\Region;
use App\Models\World\Residents\WorldResident;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<WorldResident>
 */
class WorldResidentFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'region_id' => Region::factory(),
            'assistant_id' => Assistant::factory(),
            'position' => ['x' => 0, 'y' => 0, 'z' => 0],
            'rotation' => ['x' => 0, 'y' => 0, 'z' => 0],
            'behavior' => WorldResidentBehavior::Stationary,
        ];
    }
}
