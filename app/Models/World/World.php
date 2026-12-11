<?php

namespace App\Models\World;

use App\Enums\AssistantKind;
use App\Models\Ai\AiModel;
use App\Models\Media\Image;
use App\Models\User;
use App\Models\World\Facts\Fact;
use App\Models\World\Inventory\Item;
use App\Models\World\Inventory\StartingInventory;
use App\Models\World\Quests\Campaign;
use App\Models\World\Quests\Quest;
use App\Models\World\Regions\Region;
use App\Models\World\Residents\WorldResident;
use Database\Factories\World\WorldFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasManyThrough;
use Illuminate\Database\Eloquent\Relations\MorphOne;

#[Fillable(['name', 'slug', 'description', 'assistant_context_prompt', 'npc_context_prompt', 'spawn_region_id', 'spawn_passage_id', 'narrator_model_id', 'review_reveals', 'sentiment_definitions', 'creator_password'])]
#[Hidden(['creator_password'])]
class World extends Model
{
    /** @use HasFactory<WorldFactory> */
    use HasFactory;

    protected function casts(): array
    {
        return ['review_reveals' => 'boolean', 'sentiment_definitions' => 'array', 'creator_password' => 'hashed'];
    }

    /**
     * The names of the sentiments residents hold about the player in this
     * world; sentiment_definitions is a list of {name, description}.
     *
     * @return array<int, string>
     */
    public function sentimentNames(): array
    {
        return array_column($this->sentiment_definitions ?? [], 'name');
    }

    public function users(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'world_user')
            ->using(WorldUser::class)
            ->withTimestamps();
    }

    public function worldUsers(): HasMany
    {
        return $this->hasMany(WorldUser::class);
    }

    public function regions(): HasMany
    {
        return $this->hasMany(Region::class);
    }

    public function residents(): HasMany
    {
        return $this->hasMany(WorldResident::class);
    }

    public function facts(): HasManyThrough
    {
        return $this->hasManyThrough(Fact::class, WorldResident::class);
    }

    /**
     * The world's own items; items residents make belong to the session they were made in.
     */
    public function items(): HasMany
    {
        return $this->hasMany(Item::class)->whereNull('world_session_id');
    }

    public function startingInventories(): HasMany
    {
        return $this->hasMany(StartingInventory::class);
    }

    public function quests(): HasMany
    {
        return $this->hasMany(Quest::class);
    }

    public function campaigns(): HasMany
    {
        return $this->hasMany(Campaign::class);
    }

    public function narratorModel(): BelongsTo
    {
        return $this->belongsTo(AiModel::class, 'narrator_model_id');
    }

    public function spawnRegion(): BelongsTo
    {
        return $this->belongsTo(Region::class, 'spawn_region_id');
    }

    public function cardImage(): MorphOne
    {
        return $this->morphOne(Image::class, 'imageable')->where('role', 'card');
    }

    public function portraitImage(): MorphOne
    {
        return $this->morphOne(Image::class, 'imageable')->where('role', 'portrait');
    }

    public function contextPromptFor(AssistantKind $kind): string
    {
        return $kind === AssistantKind::WorldNpc ? $this->npc_context_prompt : $this->assistant_context_prompt;
    }

    /**
     * The spawn passage, or null while none is chosen or it no longer exists in its region.
     *
     * @return ?array{id: string, name: string, position: array{x: float, y: float, z: float}, facing: float, radius: float, arrival: array{x: float, y: float, z: float}, zoneId: ?string}
     */
    public function spawnPassage(): ?array
    {
        if ($this->spawn_passage_id === null) {
            return null;
        }

        return $this->spawnRegion?->regionLayout()->passage($this->spawn_passage_id);
    }

    protected static function booted(): void
    {
        static::deleting(function (World $world): void {
            $world->regions->each->delete();
        });
    }
}
