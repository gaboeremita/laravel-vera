<?php

namespace Database\Factories\Ai;

use App\Models\Ai\ImageGenModel;
use App\Models\Ai\ImageGenProvider;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<ImageGenModel>
 */
class ImageGenModelFactory extends Factory
{
    public function definition(): array
    {
        return [
            'provider_id' => ImageGenProvider::factory(),
            'name' => 'Test Image Model',
            'endpoint' => 'test/image-model',
            'config' => ['timeout' => 120],
        ];
    }
}
