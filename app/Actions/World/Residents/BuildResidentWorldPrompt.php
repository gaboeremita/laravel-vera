<?php

namespace App\Actions\World\Residents;

use App\Enums\AssistantBody;
use App\Enums\ConversationStatus;
use App\Enums\Posture;
use App\Models\Assistants\Assistant;
use App\Models\Conversations\Conversation;
use App\Models\Conversations\Message;
use App\Models\Assistants\Pose;
use App\Models\World\Regions\Region;
use App\Models\World\Residents\ResidentActivity;
use App\Models\World\Residents\WorldResident;
use App\Models\World\Sessions\WorldSession;
use Illuminate\Support\Str;
use App\Actions\World\Navigation\ResolveWorldState;

class BuildResidentWorldPrompt
{
    /**
     * Sections of the assistant's prompt a resident's own turns leave out, since no user is typing to them.
     */
    public const RESIDENT_TURN_EXCLUDED_SECTIONS = ['opening_message', 'voice mode', 'image handling', 'OOC mode', 'secret trigger', 'creator mode'];

    private const RECENT_ACTIVITY_LIMIT = 8;

    public const POST_ACTIVITY_LIMIT = 3;

    private const RECENT_CONVERSATION_LIMIT = 6;

    private const RECENT_MESSAGE_LENGTH = 300;

    private const OTHER_CONVERSATION_LIMIT = 3;

    private const OTHER_CONVERSATION_LINES = 6;

    private const RESTING_POSTURES = ['sitting', 'lying', 'reclining'];

    /**
     * @param  array{floor: ?array, zone: ?array, zoneChain: array<int, array>, distanceToUser?: ?float}  $resident
     * @param  ?array{floor: ?array, zone: ?array, zoneChain: array<int, array>}  $user
     * @param  ?array{posture: string, object: ?array, activity: ?array}  $userActivity
     * @param  array<int, string>  $stacking  who lies on top of her and whom she lies on top of
     * @param  ?string  $userTalkingWith  the name of whoever the user is busy talking with
     * @param  ?array{posture: string, object: ?array, activity: ?array}  $residentActivity  her own posture and what she is on or doing
     * @param  bool  $userInSight  whether the user is in the same room as her
     * @param  array<int, string>  $withYou  the other residents in the same room as her
     * @param  bool  $lean  for an NPC who keeps to her post: where she is and who is there, without the place's activities and things
     * @param  bool  $talkingWithYou  whether the user is the one she is talking with in this conversation
     * @return array<string, string|array<int, string>>
     */
    public function worldState(Region $region, array $resident, ?array $user, ?array $userActivity = null, array $stacking = [], ?string $userTalkingWith = null, ?array $residentActivity = null, bool $userInSight = true, array $withYou = [], bool $lean = false, bool $talkingWithYou = false): array
    {
        $layout = $region->layout ?? [];
        $state = ['you are in' => $this->placePhrase($resident).$this->activityPhrase($residentActivity)];

        if ($resident['zone'] !== null) {
            $state['here'] = $resident['zone']['description'];

            if (! $lean && $resident['zone']['activities'] !== []) {
                $state['things to do here'] = collect($resident['zone']['activities'])
                    ->map(fn (array $activity) => "{$activity['name']} [{$activity['id']}]")->all();
            }

            $objects = collect($layout['objects'] ?? [])->where('zoneId', $resident['zone']['id']);
            if (! $lean && $objects->isNotEmpty()) {
                $state['things here'] = $objects->map(fn (array $object) => $this->objectPhrase($object))->values()->all();
            }
        }

        if ($user !== null && ! $userInSight) {
            $state['the user is'] = 'somewhere out of sight';
        } elseif ($user !== null) {
            $state['the user is'] = sprintf(
                '%sin %s, %s%s%s',
                $this->relativeFloor($resident['floor'], $user['floor']),
                $this->placePhrase($user),
                $this->distancePhrase($resident['distanceToUser'] ?? null),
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
        $layout = $region->layout ?? [];
        $floors = collect($layout['floors'] ?? [])->keyBy('id');

        $groups = [
            ApplyResidentZoneAccess::OPEN => 'available places',
            ApplyResidentZoneAccess::ALLOWED => 'private places you may go into',
            ApplyResidentZoneAccess::OUTSIDE_AREA => 'outside the area you keep to, so you go there only when the user asks you to',
            ApplyResidentZoneAccess::PRIVATE => 'private places you go into only when the user asks you to',
        ];
        $zonesByAccess = collect($layout['zones'] ?? [])->groupBy(fn (array $zone) => $zone['residentAccess'] ?? ApplyResidentZoneAccess::OPEN);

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
     * The other residents who live in her home region and the short line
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

    public function worldAwareness(): string
    {
        return "Your body in this world moves only through your tools. Whenever your reply has you go somewhere, approach or leave someone, sit, lie down, recline, follow someone or stop, call the matching tool in that same reply, and let your narration describe what the tool does. Reach for your tools on your own initiative, whether or not the user asks: what_is_in shows what a place holds and what you can do there, where_can_i finds where you could do something, describe tells you more about a place or thing, go_to, follow and stop move you, use sits, lies or reclines you on a spot for an activity, zone does an activity of the place you are in, and plan does something that takes several steps, in order. go_to with target 'user' brings you to the user; in the water it swims you to the side of the pool nearest them, where you rest at the edge, and swim_to_edge takes you to the nearest side to rest there on your own. When nothing in particular calls you, wander lets you roam and explore for a while, around a place or around where you are; in the water it swims you around the pool. Reach for them whenever a thought, a mood, a craving or the conversation brings the space to mind, the way anyone glances around a room.\nPeople name things loosely; a couch can mean a sofa or the armchairs. Match what they mean to the closest fitting thing, and prefer what is near you.\nThink in steps: getting a drink is going to the bar, mixing it at the back bar, then sitting on a stool to drink it, so call plan with those steps. Anything you want to do works even with no marked spot or pose for it, such as singing at the microphone or making tea at the counter: go there, then add a do step describing it, and your narration carries it.\nPostures are exact: sitting is upright on a seat, reclining is leaning far back on a lounger, a bed or in a bath, and lying is flat on your back or side on a bed.";
    }

    /**
     * World awareness for an animal: it moves, follows, wanders and plays its own movements, and leaves objects,
     * seats and water to people.
     */
    public function animalAwareness(): string
    {
        return "You are an animal, and your body in this world moves only through your tools. Whenever your reply has you go somewhere, approach or leave someone, follow someone or stop, call the matching tool in that same reply, and let your narration describe what the tool does. Reach for your tools on your own initiative, the way an animal follows its nose: what_is_in shows what a place holds, where_can_i finds where something is, describe tells you more about a place or thing, go_to, follow and stop move you, and plan does something that takes several steps, in order. go_to with target 'user' brings you to the user. When nothing in particular calls you, wander lets you roam and sniff around for a while, around a place or around where you are.\nThink in steps the way an animal does: getting a drink is going to the water bowl, then lapping from it, so call plan with a go_to step and a pose or do step. Furniture, seats, machines and water are part of the scenery for you: you walk around them, rest on the floor beside them and stay on dry ground.";
    }

    /**
     * How an animal expresses itself: sounds and actions only.
     */
    public function animalVoice(): string
    {
        return 'You understand the gist of what anyone says and what they mean, and you answer the way your kind of animal does: with its sounds, such as barks, whines, growls or purrs, and short actions between asterisks, such as *wags tail* or *tilts head*. Every reply is made only of those sounds and actions.';
    }

    /**
     * World awareness for an NPC who keeps to her post: people come to her,
     * and her tools only tell her about the place.
     */
    public function postAwareness(): string
    {
        return "You keep to your post here, and people come to you. Talk with whoever comes by, from right where you are. Your tools tell you about the place: what_is_in shows what a place holds, where_can_i finds where something can be done, and describe tells you more about a place or thing, so you can point people the right way.\nPeople name things loosely; match what they mean to the closest fitting thing, and prefer what is near you.";
    }

    /**
     * What a pose tag does next to what the tools do, said once for the whole prompt.
     */
    public function posesAndMovement(bool $atPost, AssistantBody $body = AssistantBody::Humanoid): string
    {
        if (! $body->usesObjects()) {
            return 'A pose tag plays one of your movements where you are right now, such as wagging your tail; moving comes from your tools.';
        }

        return $atPost
            ? 'A pose tag sets your gesture or expression where you are right now.'
            : 'A pose tag sets your gesture or expression where you are right now; moving and changing posture come from your tools.';
    }

    /**
     * What she could do right now, for an idle decision: her poses by posture,
     * the activities of the place she is in, and its spots marked free, taken
     * or the user's, with how far each is from the user.
     *
     * @param  array{floor: ?array, zone: ?array, zoneChain: array<int, array>}  $location
     * @param  array<int, string>  $occupiedSpots
     * @param  ?array{x: float, y: float, z: float}  $userPoint
     * @return array<string, string|array<int, string>>
     */
    public function availableActivities(Region $region, Assistant $assistant, array $location, array $occupiedSpots, Posture $posture, ?array $userPoint = null, ?string $userSpot = null): array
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

        $zoneActivities = collect($location['zoneChain'])->flatMap(fn (array $zone) => collect($zone['activities'])->map(fn (array $activity) => "{$activity['name']} [{$activity['id']}] in {$zone['name']}"));
        if ($zoneActivities->isNotEmpty()) {
            $available['things to do in this place'] = $zoneActivities->values()->all();
        }

        $zoneIds = collect($location['zoneChain'])->pluck('id');
        $spots = collect($region->layout['objects'] ?? [])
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
                    $userPoint !== null && $spot['id'] !== $userSpot ? sprintf('%s m from the user', number_format(app(ResolveWorldState::class)->distance($spot['position'], $userPoint), 1)) : null,
                ])),
            )));
        if ($spots->isNotEmpty()) {
            $available['spots in this place'] = $spots->values()->all();
        }

        $available['elsewhere'] = 'where_can_i and what_is_in tell you what other places offer.';

        return $available;
    }

    public function idleInstruction(AssistantBody $body = AssistantBody::Humanoid): string
    {
        if (! $body->speaks()) {
            return "Your next step:\nRead the moment the way an animal does: who is near, what you hear and smell, whether someone you like is around, and how you feel, whether hungry, thirsty, curious, sleepy or eager for attention. Follow your instincts: wander and sniff around, go to water or food when you want them, go to someone you like and ask for pets, follow someone who interests you, and rest when you are tired. Act by calling one action tool (go_to, wander, follow, stop, talk_to, think or remember), call plan for something that takes several steps, use one pose tag, or stay as you are. Reply with exactly one short line of at most 20 words: a brief reason as an animal's thought in parentheses, followed by what you do as a brief action in asterisks, for example (I'm thirsty) *trots over to the water bowl*.";
        }

        return "Your next step:\nRead the moment before you choose: where you are, who is with you and what you are doing together, what you and the user last said to each other, and how that exchange felt. What this place offers is your natural first choice: its spots, its activities and the people in it. The more steps you have taken in one place, the more a change of scene appeals, so after several steps there you get restless and head somewhere else, with a reason. When you are sitting, reclining or lying, you settle in and stay a while: thinking, remembering, small gestures and talking are the natural things to do there, and you get up once you have taken several steps there or something calls you away. Life is more than actions: sometimes you simply think about something, or a memory comes back to you, most of all while you rest and now and then while you are up and about. Pick what this moment calls for, the way you would in your own life. Let the mood of your last exchange with the user carry into what you do. When someone is with you and you go elsewhere, have a reason for leaving and tell or show it to them. Act by calling one action tool (go_to, use, zone, wander, swim_to_edge, follow, stop, talk_to, think or remember), call plan for something that takes several steps, use one pose tag, or stay as you are. Reply with exactly one short line of at most 20 words: a brief reason as a thought in parentheses, followed by what you do as a brief action in asterisks, for example (I want to forget about today) *walks to the bar for a drink*.";
    }

    /**
     * The other residents in the same room as her, how far away they are, who
     * they are busy with and where her conversation with each of them stopped.
     *
     * @param  ?array{user?: array{x: float, y: float, z: float}, residents?: array<int|string, array{x: float, y: float, z: float}>}  $positions
     * @param  array<int, ?int>  $busyWith  for each resident who is busy, the resident she is talking with or on her way to
     * @return array<int, string>
     */
    public function companions(Region $region, WorldResident $resident, ?array $positions, array $busyWith = []): array
    {
        $resolveWorldState = new ResolveWorldState;
        $layout = $region->layout ?? [];
        $own = $positions['residents'][$resident->id] ?? null;
        if ($own === null) {
            return [];
        }
        $residents = $region->world->residents()->with('assistant')->get();
        $names = $residents->mapWithKeys(fn (WorldResident $candidate) => [$candidate->id => $candidate->assistant->name]);

        $inRoom = $residents
            ->reject(fn (WorldResident $other) => $other->id === $resident->id)
            ->filter(fn (WorldResident $other) => isset($positions['residents'][$other->id]) && $resolveWorldState->sharesRoom($layout, $own, $positions['residents'][$other->id]))
            ->values();
        $lastLines = $this->pausedConversationEndings($resident->assistant, $inRoom->pluck('assistant_id')->all());

        return $inRoom
            ->map(function (WorldResident $other) use ($resident, $positions, $own, $resolveWorldState, $busyWith, $names, $lastLines): string {
                $where = $this->distancePhrase($resolveWorldState->distance($own, $positions['residents'][$other->id]));
                $lastLine = $lastLines[$other->assistant_id] ?? null;
                $left = $lastLine !== null
                    ? sprintf('; your conversation with them stopped at "%s"', Str::limit((string) $lastLine, self::RECENT_MESSAGE_LENGTH, ''))
                    : '';

                $busy = array_key_exists($other->id, $busyWith)
                    ? ($busyWith[$other->id] === $resident->id ? ', busy with you' : ', busy talking with '.($names[$busyWith[$other->id]] ?? 'someone'))
                    : '';

                return "{$other->assistant->name}: {$where}{$busy}{$left}";
            })
            ->all();
    }

    /**
     * The last line of her latest paused conversation with each of the given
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
     * The resident's latest conversations in the session, with other residents
     * and with the user, so they remember them wherever they talk next. The one
     * they are in right now is left out, since it is already in front of them.
     */
    public function conversationsWithOthers(Assistant $assistant, WorldSession $session, ?Conversation $current = null): ?string
    {
        $assistantType = $assistant->getMorphClass();
        $user = $session->worldUser->user;
        $conversations = Conversation::where('world_session_id', $session->id)
            ->where(fn ($query) => $query
                ->where(fn ($query) => $query->involving($assistant)->where('owner_type', $assistantType)->where('counterpart_type', $assistantType))
                ->orWhere(fn ($query) => $query->whereMorphedTo('owner', $user)->whereMorphedTo('counterpart', $assistant)))
            ->when($current !== null, fn ($query) => $query->whereKeyNot($current->id))
            ->latest('updated_at')
            ->limit(self::OTHER_CONVERSATION_LIMIT)
            ->with(['owner', 'counterpart'])
            ->get();

        if ($conversations->isEmpty()) {
            return null;
        }

        $excerpts = $conversations->map(function (Conversation $conversation) use ($assistant, $assistantType): ?string {
            $withUser = $conversation->counterpart_type !== $conversation->owner_type;
            $otherName = $withUser ? 'the user' : ($conversation->owner->is($assistant) ? $conversation->counterpart : $conversation->owner)->name;
            $lines = $conversation->messages()->whereIn('role', ['user', 'assistant'])->whereNull('source')->whereNotNull('content')->where('content', '<>', '')->latest('id')->limit(self::OTHER_CONVERSATION_LINES)->get(['role', 'speaker_type', 'speaker_id', 'content'])->reverse()
                ->map(function (Message $message) use ($assistant, $assistantType, $withUser, $otherName): string {
                    $own = $withUser ? $message->role === 'assistant' : $message->speaker_type === $assistantType && $message->speaker_id === $assistant->id;

                    return ($own ? 'you: ' : "{$otherName}: ").Str::limit((string) $message->content, self::RECENT_MESSAGE_LENGTH, '');
                })
                ->implode("\n");

            return $lines === '' ? null : "With {$otherName}:\n{$lines}";
        })->filter();

        return $excerpts->isEmpty() ? null : $excerpts->implode("\n\n");
    }

    /**
     * What a resident is asked for on her turn in a conversation with
     * another resident.
     */
    /**
     * Who a conversation with the user is with, so every message in it is read as the user's.
     */
    public function userConversationInstruction(): string
    {
        return "Talking with the user:\nThe user is talking with you. Every message in this conversation comes from the user, and your replies go to the user.";
    }

    public function conversationTurnInstruction(string $otherName): string
    {
        return "Talking with {$otherName}:\nYou are talking with {$otherName} in person, right where you both are. Their lines come to you as messages starting with their name. Reply with what you say next, in your own voice: one to three sentences, with any action in asterisks. Follow the thread of the conversation; when it has run its course for now, or you want to pick it up another time, say your goodbye and call stop_conversation.";
    }

    public function recentActivity(Region $region, WorldSession $session, WorldResident $resident, ?int $limit = null): ?string
    {
        $activities = ResidentActivity::where('world_session_id', $session->id)
            ->where('world_resident_id', $resident->id)
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->limit($limit ?? self::RECENT_ACTIVITY_LIMIT)
            ->get();

        if ($activities->isEmpty()) {
            return null;
        }

        $zoneNames = collect($region->layout['zones'] ?? [])->pluck('name', 'id');
        $lines = $activities->map(function (ResidentActivity $activity) use ($zoneNames) {
            $line = '- '.$this->describeActivity($activity);
            if ($activity->zone_id !== null && $zoneNames->has($activity->zone_id)) {
                $line .= ', from '.$zoneNames->get($activity->zone_id);
            }
            if ($activity->reason === 'direct control') {
                $line .= ', because the user used a direct control';
            } elseif ($activity->reason !== null) {
                $line .= ', because '.$activity->reason;
            }

            $outcome = $activity->outcome ?? 'in progress';
            if ($activity->outcome_reason !== null) {
                $outcome .= " ({$activity->outcome_reason})";
            }

            return "{$line}: {$outcome}";
        });

        return "Your recent activity, newest first:\n".$lines->implode("\n");
    }

    /**
     * Her session conversation's last few messages, so her decision knows what was said and what she saw the user do.
     */
    public function recentConversation(Conversation $conversation): ?string
    {
        $messages = $conversation->messages()
            ->whereIn('role', ['user', 'assistant'])
            ->orderByDesc('id')
            ->limit(self::RECENT_CONVERSATION_LIMIT)
            ->get(['role', 'content'])
            ->reverse();

        if ($messages->isEmpty()) {
            return null;
        }

        return "Recent conversation, oldest first:\n".$messages
            ->map(fn ($message) => ($message->role === 'assistant' ? 'you: ' : 'the user: ').Str::limit((string) $message->content, self::RECENT_MESSAGE_LENGTH, ''))
            ->implode("\n");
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
     * How many steps she has taken in the place she is in and at what she is doing,
     * why she is doing it and how she put it when she started, from the
     * activity behind her current state.
     *
     * @param  ?array<string, mixed>  $zone  the place she is in
     * @param  ?array{posture: string, object: ?array, activity: ?array, pose?: ?string}  $residentActivity
     */
    public function currentActivity(WorldSession $session, WorldResident $resident, ?array $zone, ?array $residentActivity): ?string
    {
        $activities = ResidentActivity::where('world_session_id', $session->id)->where('world_resident_id', $resident->id);

        $leftLastPlaceId = $zone === null ? null : (clone $activities)->where('zone_id', '!=', $zone['id'])->latest('id')->value('id');
        $stepsHere = $zone === null ? null : (clone $activities)->where('id', '>', $leftLastPlaceId ?? 0)->count();
        $activityId = $residentActivity['activity']['id'] ?? null;
        $current = $activityId === null ? null : (clone $activities)->where('activity', $activityId)->latest('id')->first();
        $narrated = $current === null ? null : (clone $activities)->where('id', '<=', $current->id)->whereNotNull('narration')->latest('id')->first();

        $lines = collect([
            $stepsHere === null ? null : ($stepsHere === 0 ? "You have just arrived in {$zone['name']}." : "You have taken {$this->steps($stepsHere)} in {$zone['name']}."),
            $current !== null ? "You have taken {$this->steps((clone $activities)->where('id', '>=', $current->id)->count())} at it." : null,
            $current?->reason !== null ? "Why: {$current->reason}" : null,
            $narrated !== null ? "In your words when you started: {$narrated->narration}" : null,
        ])->filter();

        return $lines->isEmpty() ? null : "What you are doing now:\n".$lines->implode("\n");
    }

    private function steps(int $count): string
    {
        return $count === 1 ? 'one step' : "{$count} steps";
    }

    private function describeActivity(ResidentActivity $activity): string
    {
        return match ($activity->verb) {
            'go_to' => "walked toward {$activity->target}",
            'follow' => 'followed the user',
            'stop' => 'stopped',
            'use' => "{$activity->activity} at {$activity->target}",
            'zone' => (string) $activity->activity,
            'stay' => 'stayed put',
            'think' => "thought about {$activity->target}",
            'remember' => "remembered something from {$activity->target}",
            'pose' => "posed: {$activity->target}",
            'plan' => "planned to {$activity->target}",
            'do' => (string) $activity->target,
            'swim_to_edge' => 'swam to the side of the pool',
            'wander' => $activity->target !== null ? "wandered around {$activity->target}" : 'wandered around',
            default => $activity->verb,
        };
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

    private function distancePhrase(?float $distance): string
    {
        if ($distance === null) {
            return 'at an unknown distance';
        }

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
