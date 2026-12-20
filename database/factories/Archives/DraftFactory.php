<?php

namespace Database\Factories\Archives;

use App\Models\Archives\Document;
use App\Models\Archives\Draft;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Draft>
 */
class DraftFactory extends Factory
{
    public function definition(): array
    {
        return [
            'document_id' => Document::factory(),
            'part' => 0,
            'title' => fake()->sentence(3),
            'content' => fake()->paragraph(),
            'keywords' => fake()->words(2),
            'tags' => [fake()->word()],
            'excerpt' => fake()->sentence(),
        ];
    }
}
