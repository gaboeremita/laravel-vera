<?php

namespace App\Models\World\Inventory;

use App\Models\Archives\ArchiveEntry;
use App\Models\Assistants\Assistant;
use App\Models\Media\Image;
use App\Models\Media\Sound;
use App\Models\World\Facts\Fact;
use App\Models\World\Residents\WorldResident;
use App\Models\World\Sessions\WorldSession;
use App\Models\World\World;
use Database\Factories\World\Inventory\ItemFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\MorphOne;

#[Fillable(['world_id', 'world_session_id', 'made_by_resident_id', 'name', 'description', 'base_price', 'contents', 'use_requirement', 'consumed_on_use', 'releases_credits', 'releases_items', 'sound_id', 'reveals_fact_id', 'state_entry_id', 'offered_by_assistant_id'])]
class Item extends Model
{
    /** @use HasFactory<ItemFactory> */
    use HasFactory;

    protected function casts(): array
    {
        return ['base_price' => 'integer', 'consumed_on_use' => 'boolean', 'releases_credits' => 'integer', 'releases_items' => 'array'];
    }

    public function world(): BelongsTo
    {
        return $this->belongsTo(World::class);
    }

    public function worldSession(): BelongsTo
    {
        return $this->belongsTo(WorldSession::class);
    }

    public function madeBy(): BelongsTo
    {
        return $this->belongsTo(WorldResident::class, 'made_by_resident_id');
    }

    public function sound(): BelongsTo
    {
        return $this->belongsTo(Sound::class);
    }

    public function revealsFact(): BelongsTo
    {
        return $this->belongsTo(Fact::class, 'reveals_fact_id');
    }

    public function stateEntry(): BelongsTo
    {
        return $this->belongsTo(ArchiveEntry::class, 'state_entry_id');
    }

    public function offeredBy(): BelongsTo
    {
        return $this->belongsTo(Assistant::class, 'offered_by_assistant_id');
    }

    public function cardImage(): MorphOne
    {
        return $this->morphOne(Image::class, 'imageable')->where('role', 'card');
    }

    /**
     * The world's own items and the items made during this session.
     *
     * @param  Builder<self>  $query
     */
    public function scopeAvailableIn(Builder $query, WorldSession $session): void
    {
        $query->where('world_id', $session->worldUser->world_id)
            ->where(fn (Builder $query) => $query->whereNull('world_session_id')->orWhere('world_session_id', $session->id));
    }

    /**
     * Items by name, whatever its case.
     *
     * @param  Builder<self>  $query
     */
    public function scopeNamed(Builder $query, string $name): void
    {
        $query->whereRaw('lower(name) = ?', [mb_strtolower(trim($name))]);
    }
}
