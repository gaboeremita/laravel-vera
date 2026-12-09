<?php

namespace Database\Factories\Ai;

use App\Enums\ImageGenProviderFormat;
use App\Models\Ai\ImageGenProvider;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<ImageGenProvider>
 */
class ImageGenProviderFactory extends Factory
{
    public function definition(): array
    {
        return [
            'user_id' => User::factory(),
            'name' => fake()->unique()->company(),
            'url' => 'https://fake-image.test/api/v1/images',
            'api_key' => 'test-key',
            'format' => ImageGenProviderFormat::OpenRouter,
        ];
    }
}
