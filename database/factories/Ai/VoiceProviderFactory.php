<?php

namespace Database\Factories\Ai;

use App\Enums\VoiceProviderFormat;
use App\Models\User;
use App\Models\Ai\VoiceProvider;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<VoiceProvider>
 */
class VoiceProviderFactory extends Factory
{
    public function definition(): array
    {
        return [
            'user_id' => User::factory(),
            'name' => fake()->unique()->company(),
            'url' => 'https://fake-tts.test/v1/audio/speech',
            'api_key' => 'test-key',
            'format' => VoiceProviderFormat::OpenAiCompatible,
        ];
    }
}
