<?php

namespace App\Models\Conversations;

use App\Contracts\RecordsAgentRun;
use App\DTOs\DataTable;
use App\Enums\RunLimit;
use App\Enums\SubagentKind;
use App\Enums\SubagentStatus;
use App\Events\SubagentUpdated;
use App\Exceptions\SubagentStopped;
use App\Models\Ai\AiModel;
use Database\Factories\Conversations\SubagentFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * A separate worker an assistant gave one task to. Its message is the user's
 * question the task came from, and the ones started together share a run. While
 * it is paused at a limit, it keeps the messages it can go on from.
 */
#[Fillable(['message_id', 'run', 'kind', 'ai_model_id', 'title', 'task', 'status', 'tool_calls', 'findings', 'usage', 'error', 'messages', 'extra_steps', 'limit_reached', 'retrieved_entries'])]
class Subagent extends Model implements RecordsAgentRun
{
    /** @use HasFactory<SubagentFactory> */
    use HasFactory;

    protected $attributes = [
        'status' => SubagentStatus::Waiting->value,
        'tool_calls' => '[]',
        'extra_steps' => 0,
    ];

    protected function casts(): array
    {
        return [
            'kind' => SubagentKind::class,
            'status' => SubagentStatus::class,
            'tool_calls' => 'array',
            'usage' => 'array',
            'messages' => 'array',
            'retrieved_entries' => 'array',
            'limit_reached' => RunLimit::class,
        ];
    }

    public function message(): BelongsTo
    {
        return $this->belongsTo(Message::class);
    }

    public function aiModel(): BelongsTo
    {
        return $this->belongsTo(AiModel::class);
    }

    /**
     * @param  Builder<self>  $query
     */
    public function scopeInRun(Builder $query, string $run): void
    {
        $query->where('run', $run)->orderBy('subagents.id');
    }

    /**
     * Moves it on to the status and tells the chat, unless it has finished already.
     *
     * @param  array<string, mixed>  $attributes
     * @param  ?SubagentStatus  $from  the only status it can be in, when others don't allow the move
     */
    public function moveTo(SubagentStatus $status, array $attributes = [], ?SubagentStatus $from = null): bool
    {
        $this->fill(['status' => $status, ...$attributes, ...($status->isFinished() ? ['messages' => null] : [])]);
        if (self::whereKey($this->id)->whereIn('status', $from === null ? SubagentStatus::unfinished() : [$from])->update($this->getDirty()) !== 1) {
            return false;
        }

        SubagentUpdated::dispatch($this->refresh());

        return true;
    }

    /**
     * The tables its findings name by their resultId.
     *
     * @return array<string, DataTable>
     */
    public function tablesInFindings(): array
    {
        return collect($this->tool_calls)
            ->pluck('result')
            ->filter(fn (?array $result): bool => isset($result['resultId']) && str_contains((string) $this->findings, $result['resultId']))
            ->mapWithKeys(fn (array $result): array => [$result['resultId'] => DataTable::fromJson($result['result'] ?? '')])
            ->filter()
            ->all();
    }

    public function providerSessionKey(): string
    {
        return hash_hmac('sha256', "subagent:{$this->id}", (string) config('app.key'));
    }

    /**
     * @throws SubagentStopped when the user stopped it or deleted the conversation since its last tool call
     */
    public function beginToolCall(string $toolName): void
    {
        if (self::whereKey($this->id)->value('status') !== SubagentStatus::Working) {
            throw new SubagentStopped;
        }
    }

    public function recordToolCall(array $toolCall): void
    {
        $this->update(['tool_calls' => [...$this->tool_calls, $toolCall]]);
        SubagentUpdated::dispatch($this);
    }

    public function endAgentRun(): void {}
}
