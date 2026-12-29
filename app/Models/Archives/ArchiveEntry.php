<?php

namespace App\Models\Archives;

use App\Contracts\Embeddable;
use App\Models\World\Inventory\Item;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\MorphToMany;
use Illuminate\Support\Str;

class ArchiveEntry extends Model implements Embeddable
{
    use HasFactory;

    private const float MIN_SIMILARITY = 0.5;

    protected $table = 'archive_entries';

    protected $fillable = [
        'title',
        'content',
        'keywords',
        'embedding',
        'archive_id',
        'document_id',
        'excerpt',
    ];

    protected $casts = [
        'keywords' => 'array',
        'embedding' => 'array',
    ];

    public function archive(): BelongsTo
    {
        return $this->belongsTo(Archive::class);
    }

    /**
     * The document it was written from, if any.
     */
    public function document(): BelongsTo
    {
        return $this->belongsTo(Document::class);
    }

    public function tags(): MorphToMany
    {
        return $this->morphToMany(Tag::class, 'taggable');
    }

    /**
     * Entries that reach a prompt through search or recall: every entry except
     * the state entries of items, which only their holders receive.
     *
     * @param  Builder<self>  $query
     */
    public function scopeRetrievable(Builder $query): void
    {
        $query->whereNotIn('id', Item::whereNotNull('state_entry_id')->select('state_entry_id'));
    }

    /**
     * Entries whose meaning is close to the embedded text, the closest first.
     *
     * @param  Builder<self>  $query
     * @param  array<int, float>  $embedding
     */
    public function scopeSimilarTo(Builder $query, array $embedding): void
    {
        $query->whereNotNull('embedding')->whereVectorSimilarTo('embedding', $embedding, minSimilarity: self::MIN_SIMILARITY);
    }

    /**
     * Like similarTo, for an embedding held in a column of an outer query.
     *
     * @param  Builder<self>  $query
     */
    public function scopeClosestToColumn(Builder $query, string $column): void
    {
        $distance = "archive_entries.embedding <=> {$query->getGrammar()->wrap($column)}";

        $query->whereRaw("({$distance}) <= ?", [1 - self::MIN_SIMILARITY])->orderByRaw($distance);
    }

    /**
     * The entry that a citation names, whatever it says now.
     *
     * @param  Builder<self>  $query
     */
    public function scopeCitedAs(Builder $query, string $citationId): void
    {
        $query->whereKey((int) Str::match('/^entry-(\d+)-/', $citationId));
    }

    /**
     * Names the entry with the text it has now, so an answer keeps citing what the assistant read after the text changes.
     */
    public function citationId(): string
    {
        return "entry-{$this->id}-".substr(md5("{$this->title}\n{$this->content}"), 0, 4);
    }

    /**
     * What an assistant reads of it and can cite.
     *
     * @return array{id: string, title: string, content: string, document: ?string}
     */
    public function citable(): array
    {
        return [
            'id' => $this->citationId(),
            'title' => $this->title,
            'content' => $this->content,
            'document' => $this->document?->name,
        ];
    }

    public function embeddingText(): string
    {
        return self::describe($this->title, $this->tags->pluck('name')->all(), $this->content);
    }

    /**
     * The text whose meaning stands for an entry.
     *
     * @param  list<string>  $tags
     */
    public static function describe(string $title, array $tags, string $content): string
    {
        return $title.($tags === [] ? '' : ' ['.implode(', ', $tags).']').": {$content}";
    }
}
