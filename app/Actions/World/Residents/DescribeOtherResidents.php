<?php

namespace App\Actions\World\Residents;

use App\Enums\ConversationStatus;
use App\Helpers\Points;
use App\Models\Assistants\Assistant;
use App\Models\Conversations\Conversation;
use App\Models\Conversations\Message;
use App\Models\World\Regions\Region;
use App\Models\World\Residents\WorldResident;
use Illuminate\Support\Str;

/**
 * The other residents as one of them knows them, told to them in their prompt:
 * who lives around them and who is in the same room.
 */
class DescribeOtherResidents
{
    private const COMPANION_LINE_LENGTH = 300;

    /**
     * The other residents who live in their home region and the short line
     * everyone there knows about them. Residents without one stay unknown.
     */
    public function neighbours(WorldResident $resident): ?string
    {
        $lines = WorldResident::with('assistant')
            ->where('world_id', $resident->world_id)
            ->where('region_id', $resident->region_id)
            ->whereKeyNot($resident->id)
            ->whereNotNull('public_description')
            ->where('public_description', '!=', '')
            ->orderBy('id')
            ->get()
            ->map(fn (WorldResident $other) => "- {$other->assistant->name}: {$other->public_description}".($other->assistant->body->speaks() ? '' : ' (an animal; answers with sounds and actions)'));

        return $lines->isEmpty() ? null : "People around here, as far as you know them:\n".$lines->implode("\n");
    }

    /**
     * The other residents in the same room as them, how far away they are, who
     * they are busy with and where their conversation with each of them stopped.
     *
     * @param  ?array{user?: array{x: float, y: float, z: float}, residents?: array<int|string, array{x: float, y: float, z: float}>}  $positions
     * @param  array<int, ?int>  $busyWith  for each resident who is busy, the resident they are talking with or on their way to
     * @return array<int, string>
     */
    public function companions(Region $region, WorldResident $resident, ?array $positions, array $busyWith = []): array
    {
        $layout = $region->regionLayout();
        $own = $positions['residents'][$resident->id] ?? null;
        if ($own === null) {
            return [];
        }
        $residents = $region->world->residents()->with('assistant')->get();
        $names = $residents->mapWithKeys(fn (WorldResident $candidate) => [$candidate->id => $candidate->assistant->name]);

        $inRoom = $residents
            ->reject(fn (WorldResident $other) => $other->id === $resident->id)
            ->filter(fn (WorldResident $other) => $layout->sharesRoom($own, $positions['residents'][$other->id] ?? null))
            ->values();
        $lastLines = $this->pausedConversationEndings($resident->assistant, $inRoom->pluck('assistant_id')->all());

        return $inRoom
            ->map(function (WorldResident $other) use ($resident, $positions, $own, $busyWith, $names, $lastLines): string {
                $where = DescribeSurroundings::distancePhrase(Points::distance($own, $positions['residents'][$other->id]));
                $lastLine = $lastLines[$other->assistant_id] ?? null;
                $left = $lastLine !== null
                    ? sprintf('; your conversation with them stopped at "%s"', Str::limit((string) $lastLine, self::COMPANION_LINE_LENGTH, ''))
                    : '';

                $busy = array_key_exists($other->id, $busyWith)
                    ? ($busyWith[$other->id] === $resident->id ? ', busy with you' : ', busy talking with '.($names[$busyWith[$other->id]] ?? 'someone'))
                    : '';

                return "{$other->assistant->name}: {$where}{$busy}{$left}";
            })
            ->all();
    }

    /**
     * The last line of their latest paused conversation with each of the given
     * assistants, by assistant id, in two queries however many there are.
     *
     * @param  array<int, int>  $assistantIds
     * @return array<int, string>
     */
    private function pausedConversationEndings(Assistant $assistant, array $assistantIds): array
    {
        if ($assistantIds === []) {
            return [];
        }

        $morph = $assistant->getMorphClass();
        $partnerOf = fn (Conversation $conversation) => $conversation->owner_id === $assistant->id ? $conversation->counterpart_id : $conversation->owner_id;
        $conversations = Conversation::involving($assistant)
            ->where('status', ConversationStatus::Paused)
            ->where('owner_type', $morph)
            ->where('counterpart_type', $morph)
            ->where(fn ($query) => $query->whereIn('owner_id', $assistantIds)->orWhereIn('counterpart_id', $assistantIds))
            ->latest('updated_at')
            ->get(['id', 'owner_id', 'counterpart_id'])
            ->unique($partnerOf);

        $endings = Message::whereIn('id', Message::selectRaw('max(id)')->whereIn('conversation_id', $conversations->pluck('id'))->groupBy('conversation_id'))
            ->pluck('content', 'conversation_id');

        return $conversations
            ->filter(fn (Conversation $conversation) => $endings->has($conversation->id))
            ->mapWithKeys(fn (Conversation $conversation) => [$partnerOf($conversation) => (string) $endings[$conversation->id]])
            ->all();
    }
}
