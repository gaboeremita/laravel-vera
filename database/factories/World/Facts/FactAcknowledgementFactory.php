<?php

namespace Database\Factories\World\Facts;

use App\Models\World\Facts\Fact;
use App\Models\World\Facts\FactAcknowledgement;
use App\Models\World\Residents\WorldResident;
use App\Models\World\Sessions\WorldSession;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<FactAcknowledgement>
 */
class FactAcknowledgementFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'world_session_id' => WorldSession::factory(),
            'fact_id' => Fact::factory(),
            'world_resident_id' => WorldResident::factory(),
        ];
    }
}
