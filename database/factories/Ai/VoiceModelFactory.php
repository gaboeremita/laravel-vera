<?php

namespace Database\Factories\Ai;

use App\Models\Ai\VoiceModel;
use App\Models\Ai\VoiceProvider;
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
