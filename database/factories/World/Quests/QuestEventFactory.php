<?php

namespace Database\Factories\World\Quests;

use App\Enums\World\QuestEventType;
use App\Models\World\Quests\QuestEvent;
use App\Models\World\Quests\WorldSessionQuest;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<QuestEvent>
 */
class QuestEventFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'world_session_quest_id' => WorldSessionQuest::factory(),
            'beat' => null,
            'type' => QuestEventType::Started,
            'payload' => [],
            'by_creator' => false,
        ];
    }
}
