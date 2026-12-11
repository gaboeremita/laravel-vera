<?php

namespace Database\Factories\World\Quests;

use App\Enums\World\QuestOfferStatus;
use App\Models\Conversations\Conversation;
use App\Models\World\Quests\QuestOffer;
use App\Models\World\Quests\WorldSessionQuest;
use App\Models\World\Residents\WorldResident;
use App\Models\World\Sessions\WorldSession;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<QuestOffer>
 */
class QuestOfferFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'world_session_id' => WorldSession::factory(),
            'world_session_quest_id' => WorldSessionQuest::factory(),
            'conversation_id' => Conversation::factory(),
            'world_resident_id' => WorldResident::factory(),
            'status' => QuestOfferStatus::Pending,
        ];
    }

    public function pending(): static
    {
        return $this->state(['status' => QuestOfferStatus::Pending, 'answered_at' => null]);
    }
}
