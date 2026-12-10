<?php

namespace App\Models\World\Sessions;

use App\Enums\ConversationStatus;
use App\Enums\World\InventoryHolder;
use App\Models\Assistants\Assistant;
use App\Models\Assistants\AssistantUser;
use App\Models\Conversations\Conversation;
use App\Models\World\Facts\FactAcknowledgement;
use App\Models\World\Facts\KnownFact;
use App\Models\World\Facts\RevealAttempt;
use App\Models\World\Inventory\CreditTransaction;
use App\Models\World\Inventory\HandoverRequest;
use App\Models\World\Inventory\Inventory;
use App\Models\World\Quests\Quest;
use App\Models\World\Quests\QuestOffer;
use App\Models\World\Quests\WorldSessionCampaign;
use App\Models\World\Quests\WorldSessionQuest;
use App\Models\World\Regions\Region;
use App\Models\World\Residents\ResidentActivity;
use App\Models\World\Residents\WorldResident;
use App\Models\World\WorldUser;
use Database\Factories\World\Sessions\WorldSessionFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasManyThrough;

#[Fillable(['title', 'region_id', 'position', 'arrival_facing', 'creator_mode_at', 'frozen_resident_ids'])]
class WorldSession extends Model
{
    /** @use HasFactory<WorldSessionFactory> */
    use HasFactory;

    protected function casts(): array
    {
        return ['position' => 'array', 'arrival_facing' => 'float', 'creator_mode_at' => 'datetime', 'frozen_resident_ids' => 'array'];
    }

    public function latestRunOf(Quest $quest): ?WorldSessionQuest
    {
        return $this->questRuns()->where('quest_id', $quest->id)->latest('run')->first()?->setRelation('quest', $quest);
    }

    public function isFrozen(WorldResident $resident): bool
    {
        return in_array($resident->id, $this->frozen_resident_ids ?? [], true);
    }

    public function worldUser(): BelongsTo
    {
        return $this->belongsTo(WorldUser::class);
    }

    /**
     * The residents, quests and facts of the session's world, so a link that
     * names one inside a session only finds those of that world.
     */
    public function residents(): HasMany
    {
        return $this->worldUser->world->residents();
    }

    public function quests(): HasMany
    {
        return $this->worldUser->world->quests();
    }

    public function facts(): HasManyThrough
    {
        return $this->worldUser->world->facts();
    }

    /**
     * The player's pair with the resident's assistant.
     */
    public function assistantUserOf(WorldResident $resident): AssistantUser
    {
        return AssistantUser::where('user_id', $this->worldUser->user_id)->where('assistant_id', $resident->assistant_id)->firstOrFail();
    }

    public function conversations(): HasMany
    {
        return $this->hasMany(Conversation::class);
    }

    /**
     * The conversations residents have with each other.
     */
    public function residentConversations(): HasMany
    {
        $assistant = (new Assistant)->getMorphClass();

        return $this->conversations()->where('owner_type', $assistant)->where('counterpart_type', $assistant);
    }

    /**
     * Ends, as a pause, any conversation the resident is having with another resident.
     */
    public function pauseConversationsOf(WorldResident $resident): void
    {
        $this->residentConversations()
            ->where('status', ConversationStatus::Active)
            ->involving($resident->assistant)
            ->update(['status' => ConversationStatus::Paused]);
    }

    public function residentStates(): HasMany
    {
        return $this->hasMany(WorldSessionResident::class);
    }

    public function residentActivities(): HasMany
    {
        return $this->hasMany(ResidentActivity::class);
    }

    public function objectStates(): HasMany
    {
        return $this->hasMany(WorldSessionObject::class);
    }

    public function inventories(): HasMany
    {
        return $this->hasMany(Inventory::class);
    }

    /**
     * The residents who hold an item with a state entry in this session.
     *
     * @return array<int, int>
     */
    public function residentIdsHoldingState(): array
    {
        return $this->inventories()
            ->where('holder', InventoryHolder::Resident)
            ->whereHas('items.item', fn ($query) => $query->whereNotNull('state_entry_id'))
            ->pluck('world_resident_id')
            ->all();
    }

    /**
     * The residents who hold an offered item with no state entry in this session.
     *
     * @return array<int, int>
     */
    public function residentIdsHoldingFake(): array
    {
        return $this->inventories()
            ->where('holder', InventoryHolder::Resident)
            ->whereHas('items.item', fn ($query) => $query->whereNotNull('offered_by_assistant_id')->whereNull('state_entry_id'))
            ->pluck('world_resident_id')
            ->all();
    }

    public function creditTransactions(): HasMany
    {
        return $this->hasMany(CreditTransaction::class);
    }

    public function handoverRequests(): HasMany
    {
        return $this->hasMany(HandoverRequest::class);
    }

    public function knownFacts(): HasMany
    {
        return $this->hasMany(KnownFact::class);
    }

    public function factAcknowledgements(): HasMany
    {
        return $this->hasMany(FactAcknowledgement::class);
    }

    public function revealAttempts(): HasMany
    {
        return $this->hasMany(RevealAttempt::class);
    }

    public function questRuns(): HasMany
    {
        return $this->hasMany(WorldSessionQuest::class);
    }

    public function questOffers(): HasMany
    {
        return $this->hasMany(QuestOffer::class);
    }

    public function campaignEndings(): HasMany
    {
        return $this->hasMany(WorldSessionCampaign::class);
    }

    public function region(): BelongsTo
    {
        return $this->belongsTo(Region::class);
    }
}
