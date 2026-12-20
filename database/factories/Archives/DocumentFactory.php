<?php

namespace Database\Factories\Archives;

use App\Models\Archives\Archive;
use App\Models\Archives\Document;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Document>
 */
class DocumentFactory extends Factory
{
    public function definition(): array
    {
        return [
            'archive_id' => Archive::factory(),
            'name' => fake()->unique()->slug(2).'.md',
            'content' => '# '.fake()->sentence(3)."\n\n".fake()->paragraph(),
        ];
    }
}
