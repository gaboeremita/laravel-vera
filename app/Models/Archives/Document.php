<?php

namespace App\Models\Archives;

use App\Enums\DraftingStatus;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * A Markdown file added to an archive. Its name is its path inside the
 * compressed file it came in, or its file name when it was added on its own.
 */
class Document extends Model
{
    use HasFactory;

    protected $fillable = [
        'name',
        'content',
        'archive_id',
        'drafting_status',
        'drafting_run',
        'drafting_error',
    ];

    protected $casts = [
        'drafting_status' => DraftingStatus::class,
    ];

    public function archive(): BelongsTo
    {
        return $this->belongsTo(Archive::class);
    }

    public function drafts(): HasMany
    {
        return $this->hasMany(Draft::class);
    }

    /**
     * The documents with no drafting done or under way: new ones, ones whose
     * text changed and ones whose drafting failed.
     *
     * @param  Builder<self>  $query
     */
    public function scopeUndrafted(Builder $query): void
    {
        $query->where(fn (Builder $query) => $query->whereNull('drafting_status')->orWhere('drafting_status', DraftingStatus::Failed));
    }

    /**
     * The documents whose entries a given run is drafting. A document starts a
     * new run each time, and loses its run when its text changes.
     *
     * @param  Builder<self>  $query
     */
    public function scopeInRun(Builder $query, string $run): void
    {
        $query->where('drafting_run', $run)->where('drafting_status', DraftingStatus::Drafting);
    }
}
