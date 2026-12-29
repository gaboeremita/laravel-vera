<?php

namespace App\Actions\World\Residents;

use App\Actions\World\Inventory\BuildHeldStatePrompt;
use App\Actions\World\Inventory\ResolveInventory;
use App\Actions\World\Navigation\ResolveSpotStacking;
use App\Directors\PromptDirector;
use App\Enums\TurnSection;
use App\Models\Assistants\Assistant;
use App\Models\Conversations\Conversation;
use App\Models\World\Regions\Region;
use App\Models\World\Sessions\WorldSession;
use App\Prompts\World\ResidentToolsPrompt;
use Illuminate\Auth\Access\AuthorizationException;

class AppendWorldConversationContext
{
    public function __construct(
        private readonly ApplyResidentZoneAccess $applyResidentZoneAccess,
        private readonly DescribeSurroundings $describeSurroundings,
        private readonly DescribeOtherResidents $describeOtherResidents,
        private readonly DescribeResidentHistory $describeResidentHistory,
        private readonly ResidentInstructions $residentInstructions,
        private readonly ResolveSpotStacking $resolveSpotStacking,
        private readonly ResolveInventory $resolveInventory,
        private readonly BuildHeldStatePrompt $buildHeldStatePrompt,
    ) {}

    /**
     * @param  ?array{user?: array{x: float, y: float, z: float}, residents?: array<int|string, array{x: float, y: float, z: float}>}  $positions
     * @param  ?array{posture: string, object: ?array, activity: ?array}  $userActivity
     * @param  array<int, array{spotId: string, holders: array<int, string>}>  $stackedSpots
     * @param  ?string  $userTalkingWith  the name of whoever the user is busy talking with
     * @param  ?array{posture: string, object: ?array, activity: ?array}  $residentActivity
     * @param  array<int, ?int>  $busyResidents  for each resident who is busy, the resident they are talking with or on their way to
     * @param  ?Conversation  $current  the conversation this turn belongs to, left out of the resident's other conversations
     * @param  bool  $withUser  whether this turn answers the user in their conversation with the resident
     */
    public function handle(PromptDirector $director, Assistant $assistant, ?Region $region, ?array $positions = null, ?WorldSession $session = null, ?array $userActivity = null, array $stackedSpots = [], ?string $userTalkingWith = null, ?array $residentActivity = null, array $busyResidents = [], ?Conversation $current = null, bool $withUser = false): void
    {
        if ($region === null) {
            return;
        }

        $resident = $region->world->residents()->where('assistant_id', $assistant->id)->first();

        if ($resident === null) {
            throw new AuthorizationException('The assistant is not a resident of this world.');
        }

        $region = $this->applyResidentZoneAccess->handle($region, $resident);

        $director->append('world_context', array_values(array_filter([
            $region->world->contextPromptFor($assistant->kind),
            $region->contextPromptFor($assistant->kind),
            "You are in {$region->name}.",
            $resident->custom_prompt,
        ])));

        $layout = $region->regionLayout();
        $atPost = $resident->staysAtPost();
        if ($layout->hasZones()) {
            $director->append('world_awareness', $this->residentInstructions->worldAwareness($atPost, $assistant->body));
            if (! $atPost) {
                $director->append('world_places', ['title' => 'Places in this world', ...$this->describeSurroundings->availablePlaces($region)]);
            }
        }

        $toolsPrompt = (new ResidentToolsPrompt($assistant->toolNames()))->text();
        if ($toolsPrompt !== '') {
            $director->append('your world tools', $toolsPrompt);
        }

        if (! $assistant->body->speaks()) {
            $director->append('how you speak', $this->residentInstructions->animalVoice());
        }

        if ($withUser) {
            $director->append('talking with', $this->residentInstructions->talkingWithUser());
        }

        $neighbours = $this->describeOtherResidents->neighbours($resident);
        if ($neighbours !== null) {
            $director->append('neighbours', $neighbours);
        }

        if ($layout->hasZones()) {
            $director->append('poses and movement', $this->residentInstructions->posesAndMovement($atPost, $assistant->body));
        }

        $residentPosition = $positions['residents'][$resident->id] ?? null;
        if ($residentPosition !== null && $layout->hasZones()) {
            $director->addToTurn(TurnSection::CurrentState, 'world_state', $this->describeSurroundings->worldState(
                $region,
                $residentPosition,
                $positions['user'] ?? null,
                $residentActivity,
                $userActivity,
                $userTalkingWith,
                withYou: $this->describeOtherResidents->companions($region, $resident, $positions, $busyResidents),
                stacking: $this->resolveSpotStacking->handle($region, $resident, $stackedSpots),
                lean: $atPost,
                talkingWithYou: $withUser,
            ));
        }

        if ($session !== null) {
            $heldState = $this->buildHeldStatePrompt->handle($this->resolveInventory->forResident($session, $resident));
            if ($heldState !== null) {
                $director->addToTurn(TurnSection::CurrentState, 'held_state', $heldState);
            }

            $currentActivity = $this->describeResidentHistory->currentActivity($session, $resident, $layout->zoneAt($residentPosition), $residentActivity);
            if ($currentActivity !== null) {
                $director->addToTurn(TurnSection::CurrentState, 'current_activity', $currentActivity);
            }

            $recentActivity = $this->describeResidentHistory->recentActivity($region, $session, $resident, $atPost ? DescribeResidentHistory::POST_ACTIVITY_LIMIT : null);
            if ($recentActivity !== null) {
                $director->addToTurn(TurnSection::RecentActivity, 'recent_activity', $recentActivity);
            }

            $this->appendConversationsWithOthers($director, $assistant, $session, $current);
        }
    }

    /**
     * The latest lines of the assistant's other conversations in the session, with residents and with the user.
     */
    public function appendConversationsWithOthers(PromptDirector $director, Assistant $assistant, WorldSession $session, ?Conversation $current = null): void
    {
        $otherConversations = $this->describeResidentHistory->conversationsWithOthers($assistant, $session, $current);
        if ($otherConversations !== null) {
            $director->addToTurn(TurnSection::RecentActivity, 'conversations_with_others', $otherConversations);
        }
    }
}
