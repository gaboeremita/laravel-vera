<?php

namespace App\Actions\World\Residents;

use App\Models\Assistants\Assistant;
use App\Models\Conversations\Conversation;
use App\Models\Conversations\Message;
use App\Models\World\Regions\Region;
use App\Models\World\Residents\ResidentActivity;
use App\Models\World\Residents\WorldResident;
use App\Models\World\Sessions\WorldSession;
use Illuminate\Support\Str;

/**
 * What a resident has been doing and saying in a session, told to them in
 * their prompt.
 */
class DescribeResidentHistory
{
    public const POST_ACTIVITY_LIMIT = 3;

    private const RECENT_ACTIVITY_LIMIT = 8;

    private const RECENT_CONVERSATION_LIMIT = 6;

    private const RECENT_MESSAGE_LENGTH = 300;

    private const OTHER_CONVERSATION_LIMIT = 3;

    private const OTHER_CONVERSATION_LINES = 6;

    /**
     * How many steps they have taken in the place they are in and at what they
     * are doing, why they are doing it and how they put it when they started,
     * from the activity behind their current state.
     *
     * @param  ?array<string, mixed>  $zone  the place they are in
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

        $zoneNames = collect($region->regionLayout()->zones)->pluck('name', 'id');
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
     * Their session conversation's last few messages, so their decision knows what was said and what they saw the user do.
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
}
