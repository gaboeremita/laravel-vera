<?php

use App\Models\User;
use App\Models\Ai\VoiceProvider;
use Database\Seeders\VoiceProviderSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

it('gives every user their own presets and adds no duplicates when re-run', function () {
    [$first, $second] = User::factory()->count(2)->create();

    $this->seed(VoiceProviderSeeder::class);
    $this->seed(VoiceProviderSeeder::class);

    $presetCount = $first->voiceProviders()->count();
    expect($presetCount)->toBeGreaterThan(0)
        ->and($second->voiceProviders()->count())->toBe($presetCount)
        ->and(VoiceProvider::count())->toBe($presetCount * 2)
        ->and($first->voiceProviders()->firstWhere('name', 'Orpheus')->models()->count())->toBe(1);
});
