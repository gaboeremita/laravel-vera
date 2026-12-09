<?php

namespace App\Models\World\Residents;

use App\Enums\AssistantKind;
use App\Enums\World\WorldResidentBehavior;
use App\Models\Assistants\Assistant;
use App\Models\Assistants\AssistantUser;
use App\Models\User;
use App\Models\World\Facts\Fact;
use App\Models\World\Regions\Region;
use App\Models\World\World;
use App\Services\LlmProviders\LlmManager;
use Database\Factories\World\Residents\WorldResidentFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['region_id', 'assistant_id', 'position', 'rotation', 'behavior', 'behavior_settings', 'opening_message', 'custom_prompt', 'public_description', 'zone_access'])]
class WorldResident extends Model
{
    /** @use HasFactory<WorldResidentFactory> */
    use HasFactory;

    /** @var array<string, string> */
    public const DEFAULT_POSITION = ['x' => 0, 'y' => 0, 'z' => 0];

    protected function casts(): array
    {
        return ['position' => 'array', 'rotation' => 'array', 'behavior' => WorldResidentBehavior::class, 'behavior_settings' => 'array', 'zone_access' => 'array'];
    }

    /**
     * The groups she belongs to, which open private zones tagged for them.
     *
     * @return array<int, string>
     */
    public function accessTags(): array
    {
        return array_values($this->zone_access['tags'] ?? []);
    }

    /**
     * The private zones she may enter on her own, by id.
     *
     * @return array<int, string>
     */
    public function accessZoneIds(): array
    {
        return array_values($this->zone_access['zones'] ?? []);
    }

    /**
     * The zones she keeps to, by id, zones inside them included; empty when
     * she may go anywhere.
     *
     * @return array<int, string>
     */
    public function areaZoneIds(): array
    {
        return array_values($this->behavior_settings['area'] ?? []);
    }

    /**
     * The activities, by id, during which they make items; empty when they make none.
     *
     * @return array<int, string>
     */
    public function makesItemsAt(): array
    {
        return array_values($this->behavior_settings['makesItemsAt'] ?? []);
    }

    /**
     * An NPC that stays put or walks its route keeps to it when someone talks
     * to her, so she is given no tools that move her.
     */
    public function staysAtPost(): bool
    {
        return $this->assistant?->kind === AssistantKind::WorldNpc
            && in_array($this->behavior, [WorldResidentBehavior::Stationary, WorldResidentBehavior::Route], true);
    }

    protected static function booted(): void
    {
        static::creating(function (WorldResident $resident): void {
            $resident->world_id ??= Region::findOrFail($resident->region_id)->world_id;
        });
    }

    /**
     * Whether their model, as chosen by this user, can call tools, which
     * holding items or facts depends on.
     */
    public function canCallToolsFor(User $user): bool
    {
        $assistantUser = AssistantUser::where('assistant_id', $this->assistant_id)->where('user_id', $user->id)->first();

        return $assistantUser !== null && (new LlmManager)->resolveModelForAssistantUser($assistantUser)?->supports_tools === true;
    }

    public function world(): BelongsTo
    {
        return $this->belongsTo(World::class);
    }

    public function assistant(): BelongsTo
    {
        return $this->belongsTo(Assistant::class);
    }

    public function region(): BelongsTo
    {
        return $this->belongsTo(Region::class);
    }

    public function facts(): HasMany
    {
        return $this->hasMany(Fact::class);
    }

    /**
     * The facts they can act on once the player knows them.
     */
    public function relayedFacts(): BelongsToMany
    {
        return $this->belongsToMany(Fact::class, 'fact_relays');
    }
}
