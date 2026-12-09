<?php

namespace Database\Factories;

use App\Models\VoiceModel;
use App\Models\VoiceProvider;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<VoiceModel>
 */
class VoiceModelFactory extends Factory
{
    public function definition(): array
    {
        return [
            'provider_id' => VoiceProvider::factory(),
            'name' => 'Test Voice Model',
            'endpoint' => 'test-voice-model',
            'voices' => ['tara'],
            'config' => ['timeout' => 30],
        ];
    }
}
