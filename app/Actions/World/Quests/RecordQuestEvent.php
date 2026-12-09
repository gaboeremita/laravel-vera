<?php

namespace App\Actions\World\Quests;

use App\Enums\World\QuestEventType;
use App\Models\World\Quests\QuestEvent;
use App\Models\World\Quests\WorldSessionQuest;

/**
 * The one way a run's log is written.
 */
class RecordQuestEvent
{
    /**
     * @param  array<string, mixed>  $payload
     */
    public function handle(WorldSessionQuest $run, QuestEventType $type, ?string $beat = null, array $payload = [], bool $byCreator = false): QuestEvent
    {
        return QuestEvent::create([
            'world_session_quest_id' => $run->id,
            'beat' => $beat,
            'type' => $type,
            'payload' => $payload,
            'by_creator' => $byCreator,
        ]);
    }
}
