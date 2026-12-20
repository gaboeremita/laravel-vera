<?php

namespace App\Models\Archives;

use App\Contracts\Embeddable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * An entry a model wrote from a document, waiting for the user to accept it
 * into the archive. Its excerpt is the text of the document it comes from.
 */
class Draft extends Model implements Embeddable
{
    use HasFactory;

    protected $fillable = [
        'part',
        'title',
        'content',
        'keywords',
        'tags',
        'excerpt',
        'embedding',
        'document_id',
    ];

    protected $casts = [
        'keywords' => 'array',
        'tags' => 'array',
        'embedding' => 'array',
    ];

    public function document(): BelongsTo
    {
        return $this->belongsTo(Document::class);
    }

    public function closestEntry(): BelongsTo
    {
        return $this->belongsTo(ArchiveEntry::class);
    }

    /**
     * Loads the entry of the archive closest in meaning to each draft, if any is close.
     *
     * @param  Builder<self>  $query
     */
    public function scopeWithClosestEntry(Builder $query, Archive $archive): void
    {
        $query->select('drafts.*')
            ->addSelect(['closest_entry_id' => $archive->entries()->getQuery()
                ->retrievable()
                ->closestToColumn('drafts.embedding')
                ->select('archive_entries.id')
                ->limit(1)])
            ->with('closestEntry');
    }

    public function embeddingText(): string
    {
        return ArchiveEntry::describe($this->title, $this->tags, $this->content);
    }
}
