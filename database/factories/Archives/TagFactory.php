<?php

namespace Database\Factories\Archives;

use App\Models\Archives\Tag;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Tag>
 */
class TagFactory extends Factory
{
    public function definition(): array
    {
        return [
            'name' => fake()->unique()->word(),
            'user_id' => User::factory(),
        ];
    }
}
