<?php

namespace Database\Factories\Assistants;

use App\Enums\Posture;
use App\Models\Assistants\Assistant;
use App\Models\Assistants\Pose;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Pose>
 */
class PoseFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'assistant_id' => Assistant::factory(),
            'name' => $this->faker->unique()->word(),
        ];
    }

    public function posture(Posture $posture): static
    {
        return $this->state(fn () => ['posture' => $posture]);
    }

    public function restricted(): static
    {
        return $this->state(fn () => ['restricted' => true]);
    }

    public function held(): static
    {
        return $this->state(fn () => ['hold' => true]);
    }
}
