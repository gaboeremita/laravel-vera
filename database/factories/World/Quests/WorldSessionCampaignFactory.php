<?php

namespace Database\Factories\World\Quests;

use App\Enums\World\EndingStatus;
use App\Models\World\Quests\Campaign;
use App\Models\World\Sessions\WorldSession;
use App\Models\World\Quests\WorldSessionCampaign;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<WorldSessionCampaign>
 */
class WorldSessionCampaignFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'world_session_id' => WorldSession::factory(),
            'campaign_id' => Campaign::factory(),
            'ending' => null,
            'ending_status' => EndingStatus::Pending,
        ];
    }
}
