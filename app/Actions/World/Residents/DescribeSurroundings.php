<?php

namespace App\Actions\World\Residents;

use App\Enums\ConversationStatus;
use App\Enums\Posture;
use App\Helpers\Points;
use App\Models\Assistants\Assistant;
use App\Models\Assistants\Pose;
use App\Models\Conversations\Conversation;
use App\Models\Conversations\Message;
use App\Models\World\Regions\Region;
use App\Models\World\Residents\WorldResident;
use Illuminate\Support\Str;

/**
 * What is around a resident, told to them in their prompt: where they are,
 * who is there, what they can do and the other places they know.
 */
class DescribeSurroundings
{
    private const COMPANION_LINE_LENGTH = 300;

    private const RESTING_POSTURES = ['sitting', 'lying', 'reclining'];

    /**
     * @param  array{x: float, y: float, z: float}  $point  where they are
     * @param  ?array{x: float, y: float, z: float}  $userPoint
     * @param  ?array{posture: string, object: ?array, activity: ?array, pose?: ?string}  $residentActivity
     * @param  ?array{posture: string, object: ?array, activity: ?array, pose?: ?string}  $userActivity
     * @param  ?string  $userTalkingWith  the name of whoever the user is busy talking with
     * @param  array<int, string>  $withYou  the other residents in the same room as them
     * @param  array<int, string>  $stacking  who lies on top of them and whom they lie on top of
     * @param  bool  $lean  for an NPC who keeps to their post: where they are and who is there, without the place's activities and things
     * @param  bool  $talkingWithYou  whether the user is the one they are talking with in this conversation
     * @return array<string, string|array<int, string>>
     */
    public function worldState(Region $region, array $point, ?array $userPoint = null, ?array $residentActivity = null, ?array $userActivity = null, ?string $userTalkingWith = null, array $withYou = [], array $stacking = [], bool $lean = false, bool $talkingWithYou = false): array
    {
        $layout = $region->regionLayout();
        $location = $layout->locate($point);
        $zone = $location['zone'];
        $state = ['you are in' => $this->placePhrase($location).$this->activityPhrase($residentActivity)];

        if ($zone !== null) {
            $state['here'] = $zone['description'];

            if (! $lean && $zone['activities'] !== []) {
                $state['things to do here'] = collect($zone['activities'])
                    ->map(fn (array $activity) => "{$activity['name']} [{$activity['id']}]")->all();
            }

            $objects = collect($layout->objects)->where('zoneId', $zone['id']);
            if (! $lean && $objects->isNotEmpty()) {
                $state['things here'] = $objects->map(fn (array $object) => $this->objectPhrase($object))->values()->all();
            }
        }

        if ($userPoint !== null && ! $layout->sharesRoom($point, $userPoint)) {
            $state['the user is'] = 'somewhere out of sight';
        } elseif ($userPoint !== null) {
            $user = $layout->locate($userPoint);
            $state['the user is'] = sprintf(
                '%sin %s, %s%s%s',
                $this->relativeFloor($location['floor'], $user['floor']),
                $this->placePhrase($user),
                $this->distancePhrase(Points::distance($point, $userPoint)),
                $this->activityPhrase($userActivity),
                match (true) {
                    $talkingWithYou => ', talking with you',
                    $userTalkingWith !== null => ", busy talking with {$userTalkingWith}",
                    default => '',
                },
            );
        }

        if ($withYou !== []) {
            $state['here with you'] = $withYou;
        }

        if ($stacking !== []) {
            $state['sharing your spot'] = $stacking;
        }

        return $state;
    }

    /**
     * Every place they may know of, by name and id, grouped by whether they
     * may go there on their own and then by floor, so each access note is
     * said once for its group.
     *
     * @return array<string, array<int|string, mixed>> places by group label, then by floor name when the region has floors
     */
    public function availablePlaces(Region $region): array
    {
        $layout = $region->regionLayout();
        $floors = collect($layout->floors)->keyBy('id');

        $groups = [
            ApplyResidentZoneAccess::OPEN => 'available places',
            ApplyResidentZoneAccess::ALLOWED => 'private places you may go into',
            ApplyResidentZoneAccess::OUTSIDE_AREA => 'outside the area you keep to, so you go there only when the user asks you to',
            ApplyResidentZoneAccess::PRIVATE => 'private places you go into only when the user asks you to',
        ];
        $zonesByAccess = collect($layout->zones)->groupBy(fn (array $zone) => $zone['residentAccess'] ?? ApplyResidentZoneAccess::OPEN);

        return collect($groups)
            ->filter(fn (string $label, string $access) => $zonesByAccess->has($access))
            ->mapWithKeys(fn (string $label, string $access) => [$label => $zonesByAccess[$access]])
            ->map(function ($zones) use ($floors): array {
                $names = fn ($zones) => $zones->map(fn (array $zone) => "{$zone['name']} [{$zone['id']}]")->values()->all();
                if ($floors->isEmpty()) {
                    return $names($zones);
                }

                return $zones
                    ->groupBy(fn (array $zone) => $floors[$zone['floorId'] ?? '']['name'] ?? 'elsewhere')
                    ->map(fn ($onFloor) => $names($onFloor))
                    ->all();
            })
            ->all();
    }

    /**
     * What they could do right now, for an idle decision: their poses by
     * posture, the activities of the place they are in, and its spots marked
     * free, taken or the user's, with how far each is from the user.
     *
     * @param  ?array{x: float, y: float, z: float}  $point  where they are
     * @param  array<int, string>  $occupiedSpots
     * @param  ?array{x: float, y: float, z: float}  $userPoint
     * @return array<string, string|array<int, string>>
     */
    public function availableActivities(Region $region, Assistant $assistant, ?array $point, array $occupiedSpots, Posture $posture, ?array $userPoint = null, ?string $userSpot = null): array
    {
        $available = ['you are' => $posture->value];

        $poses = $assistant->poses()->orderBy('id')->get(['name', 'posture', 'restricted'])
            ->filter(fn (Pose $pose) => $pose->isChosen($assistant->body));
        $describePoses = fn ($group) => $group->groupBy('name')
            ->map(fn ($versions, string $name) => sprintf('%s (%s)', $name, $versions->map(fn ($pose) => $pose->posture->value)->implode(', ')))
            ->values()->all();
        if ($poses->isNotEmpty()) {
            [$restricted, $regular] = $poses->partition(fn ($pose) => $pose->restricted);
            $available['poses'] = ['regular' => $describePoses($regular), 'restricted' => $describePoses($restricted)];
        }

        if (! $assistant->body->usesObjects()) {
            $available['elsewhere'] = 'where_can_i and what_is_in tell you what other places hold.';

            return $available;
        }

        $layout = $region->regionLayout();
        $zoneChain = collect($layout->locate($point)['zoneChain']);
        $zoneActivities = $zoneChain->flatMap(fn (array $zone) => collect($zone['activities'])->map(fn (array $activity) => "{$activity['name']} [{$activity['id']}] in {$zone['name']}"));
        if ($zoneActivities->isNotEmpty()) {
            $available['things to do in this place'] = $zoneActivities->values()->all();
        }

        $zoneIds = $zoneChain->pluck('id');
        $spots = collect($layout->objects)
            ->filter(fn (array $object) => $zoneIds->contains($object['zoneId']))
            ->flatMap(fn (array $object) => collect($object['spots'])->map(fn (array $spot) => sprintf(
                '%s [%s] at the %s: %s (%s)',
                $spot['id'],
                $object['id'],
                $object['name'],
                collect($spot['activities'])->map(fn (array $activity) => "{$activity['name']} [{$activity['id']}]")->implode(', '),
                implode(', ', array_filter([
                    match (true) {
                        $spot['id'] === $userSpot => 'the user is here',
                        in_array($spot['id'], $occupiedSpots, true) => 'taken',
                        default => 'free',
                    },
                    $userPoint !== null && $spot['id'] !== $userSpot ? sprintf('%s m from the user', number_format(Points::distance($spot['position'], $userPoint), 1)) : null,
                ])),
            )));
        if ($spots->isNotEmpty()) {
            $available['spots in this place'] = $spots->values()->all();
        }

        $available['elsewhere'] = 'where_can_i and what_is_in tell you what other places offer.';

        return $available;
    }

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
                $where = $this->distancePhrase(Points::distance($own, $positions['residents'][$other->id]));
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

    /**
     * Someone's posture, the thing they are on or at, the activity they are doing there and the pose they hold.
     *
     * @param  ?array{posture: string, object: ?array, activity: ?array, pose?: ?string}  $bodyActivity
     */
    private function activityPhrase(?array $bodyActivity): string
    {
        if ($bodyActivity === null) {
            return '';
        }

        ['posture' => $posture, 'object' => $object, 'activity' => $activity] = $bodyActivity;
        $pose = $bodyActivity['pose'] ?? null;
        $preposition = in_array($posture, self::RESTING_POSTURES, true) ? 'on' : 'at';
        $position = trim(($posture === 'standing' ? '' : $posture).($object !== null ? " {$preposition} the {$object['name']}" : ''));

        return collect([
            $position,
            $activity !== null ? "doing \"{$activity['name']}\"" : '',
            $pose !== null ? "holding the pose \"{$pose}\"" : '',
        ])->filter()->map(fn (string $part) => ", {$part}")->implode('');
    }

    /**
     * @param  array{floor: ?array, zone: ?array, zoneChain: array<int, array>}  $location
     */
    private function placePhrase(array $location): string
    {
        $place = $location['zoneChain'] === []
            ? 'no marked place'
            : collect($location['zoneChain'])->reverse()->pluck('name')->implode(', inside ');

        return $location['floor'] !== null ? "{$place}, on the {$location['floor']['name']}" : $place;
    }

    private function relativeFloor(?array $residentFloor, ?array $userFloor): string
    {
        if ($residentFloor === null || $userFloor === null || $residentFloor['id'] === $userFloor['id']) {
            return '';
        }

        return $userFloor['minY'] > $residentFloor['minY'] ? 'upstairs, ' : 'downstairs, ';
    }

    private function distancePhrase(float $distance): string
    {
        return $distance < 1 ? 'less than 1 m away from you' : sprintf('about %d m away from you', round($distance));
    }

    private function objectPhrase(array $object): string
    {
        $spots = collect($object['spots'])->map(fn (array $spot) => sprintf(
            '%s (%s)',
            $spot['id'],
            collect($spot['activities'])->map(fn (array $activity) => $activity['posture'] !== null
                ? "{$activity['name']} [{$activity['id']}], {$activity['posture']}"
                : "{$activity['name']} [{$activity['id']}]")->implode('; '),
        ));

        $phrase = "{$object['name']} [{$object['id']}]: {$object['description']}";

        return $spots->isEmpty() ? $phrase : $phrase.' Spots: '.$spots->implode(', ');
    }
}
