<?php

namespace App\Models\Conversations;

use App\Contracts\RecordsAgentRun;
use App\Enums\ConversationStatus;
use App\Models\Assistants\Assistant;
use App\Models\Assistants\AssistantUser;
use App\Models\User;
use App\Models\World\Residents\WorldResident;
use App\Models\World\Sessions\WorldSession;
use App\Services\AgentLoop\Tools\RunProgramTool;
use Database\Factories\Conversations\ConversationFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasManyThrough;
use Illuminate\Database\Eloquent\Relations\MorphTo;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\LazyCollection;

/**
 * Always between two parties: the owner, who started it, and the counterpart
 * they talk to. Either can be a user or an assistant.
 */
#[Fillable(['owner_type', 'owner_id', 'counterpart_type', 'counterpart_id', 'status', 'resumed_at', 'world_session_id', 'discord_channel_id', 'title', 'long_term_memory', 'memory_checkpoint_message_id', 'memory_summarizing_at', 'auto_summarize_enabled', 'creator_mode_at'])]
class Conversation extends Model implements RecordsAgentRun
{
    /** @use HasFactory<ConversationFactory> */
    use HasFactory;

    /**
     * A conversation between residents with no line for this long counts as
     * stopped, so a closed tab never keeps anyone busy.
     */
    public const BUSY_SECONDS = 120;

    /**
     * The title of a conversation until its first message names it.
     */
    public const string NEW_TITLE = 'New conversation';

    private const string MEMORY_SEPARATOR = "\n\n---\n\n";

    protected $attributes = [
        'status' => 'active',
    ];

    protected function casts(): array
    {
        return [
            'status' => ConversationStatus::class,
            'resumed_at' => 'datetime',
            'creator_mode_at' => 'datetime',
        ];
    }

    public function owner(): MorphTo
    {
        return $this->morphTo();
    }

    public function counterpart(): MorphTo
    {
        return $this->morphTo();
    }

    public function worldSession(): BelongsTo
    {
        return $this->belongsTo(WorldSession::class);
    }

    public function reportExports(): HasMany
    {
        return $this->hasMany(ReportExport::class);
    }

    public function messages(): HasMany
    {
        return $this->hasMany(Message::class);
    }

    public function subagents(): HasManyThrough
    {
        return $this->hasManyThrough(Subagent::class, Message::class);
    }

    /**
     * The messages the long-term memory doesn't cover yet.
     */
    public function unsummarizedMessages(): HasMany
    {
        return $this->messages()->where('id', '>', $this->memory_checkpoint_message_id ?? 0);
    }

    /**
     * @return list<string> the long-term memory, one entry per summary, oldest first
     */
    public function memorySummaries(): array
    {
        return filled($this->long_term_memory) ? explode(self::MEMORY_SEPARATOR, $this->long_term_memory) : [];
    }

    /**
     * Adds a summary of the messages up to the given one to the long-term memory.
     */
    public function rememberUpTo(int $messageId, string $summary): void
    {
        $this->update([
            'long_term_memory' => implode(self::MEMORY_SEPARATOR, [...$this->memorySummaries(), $summary]),
            'memory_checkpoint_message_id' => $messageId,
        ]);
    }

    public function observers(): HasMany
    {
        return $this->hasMany(ConversationObserver::class);
    }

    /**
     * The user–assistant pair a user's chat with an assistant belongs to, or
     * null for a conversation between two assistants.
     */
    public function assistantUser(): ?AssistantUser
    {
        [$user, $assistant] = match (true) {
            $this->owner_type === (new User)->getMorphClass() && $this->counterpart_type === (new Assistant)->getMorphClass() => [$this->owner_id, $this->counterpart_id],
            $this->owner_type === (new Assistant)->getMorphClass() && $this->counterpart_type === (new User)->getMorphClass() => [$this->counterpart_id, $this->owner_id],
            default => [null, null],
        };

        return $user === null ? null : AssistantUser::where('user_id', $user)->where('assistant_id', $assistant)->first();
    }

    /**
     * The user's chat with a resident in a world session, started when there
     * is none yet.
     */
    public static function withResident(WorldSession $session, WorldResident $resident): self
    {
        $assistantUser = $session->assistantUserOf($resident);

        return $assistantUser->conversations()->where('world_session_id', $session->id)->first()
            ?? $assistantUser->conversations()->create(['title' => self::NEW_TITLE, 'world_session_id' => $session->id]);
    }

    public function involves(Model $party): bool
    {
        return ($this->owner_type === $party->getMorphClass() && $this->owner_id === $party->getKey())
            || ($this->counterpart_type === $party->getMorphClass() && $this->counterpart_id === $party->getKey());
    }

    /**
     * A user sees their own chats and every conversation between assistants
     * they have.
     */
    public function isVisibleTo(User $user): bool
    {
        if ($this->involves($user)) {
            return true;
        }

        $assistantIds = $user->assistants()->pluck('assistants.id');
        $assistant = (new Assistant)->getMorphClass();

        return ($this->owner_type === $assistant && $assistantIds->contains($this->owner_id))
            || ($this->counterpart_type === $assistant && $assistantIds->contains($this->counterpart_id));
    }

    /**
     * @param  Builder<self>  $query
     */
    public function scopeVisibleTo(Builder $query, User $user): void
    {
        $assistantIds = $user->assistants()->pluck('assistants.id');
        $assistant = (new Assistant)->getMorphClass();
        $userType = $user->getMorphClass();

        $query->where(function (Builder $query) use ($user, $userType, $assistant, $assistantIds): void {
            $query->where(fn (Builder $query) => $query->where('owner_type', $userType)->where('owner_id', $user->id))
                ->orWhere(fn (Builder $query) => $query->where('counterpart_type', $userType)->where('counterpart_id', $user->id))
                ->orWhere(fn (Builder $query) => $query->where('owner_type', $assistant)->whereIn('owner_id', $assistantIds))
                ->orWhere(fn (Builder $query) => $query->where('counterpart_type', $assistant)->whereIn('counterpart_id', $assistantIds));
        });
    }

    /**
     * Conversations between residents that are going on right now.
     *
     * @param  Builder<self>  $query
     */
    public function scopeLiveInSession(Builder $query, int $sessionId): void
    {
        $query->where('world_session_id', $sessionId)
            ->where('status', ConversationStatus::Active)
            ->where('owner_type', (new Assistant)->getMorphClass())
            ->where('updated_at', '>=', now()->subSeconds(self::BUSY_SECONDS));
    }

    /**
     * @param  Builder<self>  $query
     */
    public function scopeInvolving(Builder $query, Model $party): void
    {
        $query->where(fn (Builder $query) => $query->whereMorphedTo('owner', $party)->orWhereMorphedTo('counterpart', $party));
    }

    /**
     * @param  Builder<self>  $query
     */
    public function scopeBetween(Builder $query, Model $first, Model $second): void
    {
        $query->where(function (Builder $query) use ($first, $second): void {
            $query->where(fn (Builder $query) => $query->whereMorphedTo('owner', $first)->whereMorphedTo('counterpart', $second))
                ->orWhere(fn (Builder $query) => $query->whereMorphedTo('owner', $second)->whereMorphedTo('counterpart', $first));
        });
    }

    /**
     * The tools called for the reply being written, for the chat to show, ending with
     * the one that is running. Results stay out, because they can be large.
     *
     * @return list<array{name: string, error: ?string, isRunning: bool}>
     */
    public function toolCallsSoFar(): array
    {
        $running = Cache::get($this->runningToolKey());

        return $this->toolCallsSinceLastReply()
            ->toBase()
            ->get(['tool_calls->0->name as name', 'tool_calls->0->error as error', 'tool_calls->0->result->error as resultError'])
            ->map(fn (object $call): array => ['name' => $call->name, 'error' => $call->error ?? $call->resultError, 'isRunning' => false])
            ->when($running !== null, fn (Collection $calls): Collection => $calls->push(['name' => $running, 'error' => null, 'isRunning' => true]))
            ->all();
    }

    public function beginToolCall(string $toolName): void
    {
        Cache::put($this->runningToolKey(), $toolName, config('agent.progress_cache_ttl'));
    }

    public function recordToolCall(array $toolCall): void
    {
        $this->messages()->create(['role' => 'tool_call', 'tool_calls' => [$toolCall]]);
        Cache::forget($this->runningToolKey());
    }

    public function endAgentRun(): void
    {
        Cache::forget($this->runningToolKey());
    }

    private function runningToolKey(): string
    {
        return "running-tool:{$this->id}";
    }

    /**
     * The value sent to model providers so every request of this conversation
     * shares one provider-side cache, without exposing the database id.
     */
    public function providerSessionKey(): string
    {
        return hash_hmac('sha256', "conversation:{$this->id}", (string) config('app.key'));
    }

    /**
     * Every tool call made here, by the assistant and then by its subagents, in order. One
     * row is read at a time, because results can be large.
     *
     * @return LazyCollection<int, array{name: string, arguments: array<string, mixed>, result: ?array<string, mixed>, error: ?string}>
     */
    public function toolCalls(): LazyCollection
    {
        return $this->messages()->where('role', 'tool_call')->oldest('id')->select(['id', 'tool_calls'])->cursor()
            ->concat(Subagent::whereIn('message_id', $this->messages()->select('id'))->oldest('id')->select(['id', 'tool_calls'])->cursor())
            ->flatMap(fn (Message|Subagent $caller): array => $caller->tool_calls);
    }

    /**
     * The archive entries that were added to the prompts of the assistant and its subagents here.
     *
     * @return list<array{id: string, title: string, content: string, document: ?string}>
     */
    public function retrievedEntries(): array
    {
        return $this->messages()->whereNotNull('retrieved_entries')->pluck('retrieved_entries')
            ->concat($this->subagents()->whereNotNull('subagents.retrieved_entries')->pluck('subagents.retrieved_entries'))
            ->flatten(1)
            ->all();
    }

    /**
     * The tool call that returned a result, made by the assistant or one of its subagents here.
     *
     * @return array{name: string, result: array{resultId: string, result?: string}}|null
     */
    public function toolCallReturning(string $resultId): ?array
    {
        return $this->toolCalls()->firstWhere('result.resultId', $resultId);
    }

    /**
     * The ids of the charts the assistant drew for the reply it is writing.
     *
     * @return list<string>
     */
    public function chartsDrawnSinceLastReply(): array
    {
        return $this->toolCallsSinceLastReply()
            ->pluck('tool_calls')
            ->flatten(1)
            ->pluck('result.chart.id')
            ->filter()
            ->values()
            ->all();
    }

    /**
     * One row for each tool call since the last message, in order.
     */
    private function toolCallsSinceLastReply(): HasMany
    {
        return $this->messages()
            ->where('role', 'tool_call')
            ->where('id', '>', $this->messages()->where('role', '!=', 'tool_call')->max('id') ?? 0)
            ->oldest('id');
    }

    /**
     * The programs the assistant shared with its subagents while answering a question, oldest first.
     *
     * @return list<array{name: string, arguments: array{code: string, skill?: string}, result: array<string, mixed>}>
     */
    public function programsSharedSince(Message $question): array
    {
        return $this->messages()
            ->where('role', 'tool_call')
            ->where('messages.id', '>', $question->id)
            ->whereJsonContains('tool_calls', [['name' => RunProgramTool::NAME, 'arguments' => ['share' => true]]])
            ->oldest('messages.id')
            ->pluck('tool_calls')
            ->flatten(1)
            ->filter(fn (array $toolCall): bool => $toolCall['name'] === RunProgramTool::NAME
                && ($toolCall['arguments']['share'] ?? false) === true
                && $toolCall['error'] === null
                && ! isset($toolCall['result']['error']))
            ->values()
            ->all();
    }
}
