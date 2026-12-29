<?php

namespace App\Models\Conversations;

use App\Enums\MessageSource;
use App\Enums\ReportExportStatus;
use App\Enums\RunLimit;
use App\Models\Media\Image;
use App\Models\Media\Video;
use App\Services\AgentLoop\Tools\DeliverReportTool;
use Database\Factories\Conversations\MessageFactory;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\Relations\MorphOne;
use Illuminate\Database\Eloquent\Relations\MorphTo;

class Message extends Model
{
    /** @use HasFactory<MessageFactory> */
    use HasFactory;

    protected $fillable = [
        'conversation_id',
        'role',
        'discord_message_id',
        'content',
        'thinking',
        'image',
        'expression',
        'tool_calls',
        'speaker_type',
        'speaker_id',
        'source',
        'limit_reached',
        'retrieved_entries',
        'usage',
        'request_id',
    ];

    /**
     * @var list<string>
     */
    protected $hidden = ['retrieved_entries', 'request_id'];

    /**
     * @var list<string>
     */
    protected $appends = ['emotion'];

    protected function casts(): array
    {
        return [
            'tool_calls' => 'array',
            'expression' => 'array',
            'retrieved_entries' => 'array',
            'usage' => 'array',
            'source' => MessageSource::class,
            'limit_reached' => RunLimit::class,
        ];
    }

    /**
     * The emotion she showed, kept for readers of the old emotion field.
     */
    protected function emotion(): Attribute
    {
        return Attribute::get(fn (): ?string => $this->expression['emotion'] ?? null);
    }

    /**
     * How a line was expressed, from what the tag parser found in it: the
     * emotion and pose she picked, the world action it went with, and every
     * tag removed from it, including ones she made up.
     *
     * @param  array{emotion?: ?string, pose?: ?string, tags?: array<string, array<int, string>>}  $parsed
     * @param  ?array<string, mixed>  $action
     * @param  array<int, string>  $strayTags
     * @return ?array{emotion?: string, pose?: string, action?: array<string, mixed>, tags?: array<string, array<int, string>>}
     */
    public static function expressionFrom(array $parsed, ?array $action = null, array $strayTags = []): ?array
    {
        $tags = $parsed['tags'] ?? [];
        if ($strayTags !== []) {
            $tags['stray'] = $strayTags;
        }

        $expression = array_filter([
            'emotion' => $parsed['emotion'] ?? null,
            'pose' => $parsed['pose'] ?? null,
            'action' => $action,
            'tags' => $tags,
        ], fn (mixed $value) => $value !== null && $value !== []);

        return $expression === [] ? null : $expression;
    }

    public function reportExport(): HasOne
    {
        return $this->hasOne(ReportExport::class, 'request_message_id');
    }

    public function reportPdf(): HasOne
    {
        return $this->hasOne(ReportExport::class, 'report_message_id')
            ->orderByRaw('case when status = ? then 0 when status = ? then 1 else 2 end', [ReportExportStatus::Ready->value, ReportExportStatus::Queued->value])
            ->latest('id');
    }

    public function isDeliveredReport(): bool
    {
        return $this->role === 'assistant' && $this->limit_reached === null
            && collect($this->tool_calls)->contains(fn (array $call): bool => $call['name'] === DeliverReportTool::NAME && ($call['result']['status'] ?? null) === 'delivered');
    }

    public function scopeDeliveredReports(Builder $query): void
    {
        $query->where('role', 'assistant')->whereNull('limit_reached')
            ->whereJsonContains('tool_calls', [['name' => DeliverReportTool::NAME, 'result' => ['status' => 'delivered']]]);
    }

    public function conversation(): BelongsTo
    {
        return $this->belongsTo(Conversation::class);
    }

    /**
     * Who said it, in a conversation between two assistants.
     */
    public function speaker(): MorphTo
    {
        return $this->morphTo();
    }

    /**
     * The messages the user sees, without what tools and subagents returned to the assistant.
     *
     * @param  Builder<self>  $query
     */
    public function scopeShownToUser(Builder $query): void
    {
        $query->where('role', '!=', 'tool_call')
            ->where(fn (Builder $query) => $query->whereNull('source')->orWhere('source', '!=', MessageSource::Subagents));
    }

    /**
     * The subagents started to answer this message.
     */
    public function subagents(): HasMany
    {
        return $this->hasMany(Subagent::class);
    }

    public function image(): MorphOne
    {
        return $this->morphOne(Image::class, 'imageable');
    }

    public function video(): MorphOne
    {
        return $this->morphOne(Video::class, 'videoable');
    }
}
