<?php

namespace Database\Factories\Archives;

use App\Models\Archives\Archive;
use App\Models\Archives\ArchiveEntry;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<ArchiveEntry>
 */
class ArchiveEntryFactory extends Factory
{
    public function definition(): array
    {
        return [
            'archive_id' => Archive::factory(),
            'title' => fake()->sentence(3),
            'content' => fake()->paragraph(),
            'keywords' => fake()->words(3),
            'embedding' => null,
        ];
    }
}
