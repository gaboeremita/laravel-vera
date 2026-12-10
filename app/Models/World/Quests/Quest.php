<?php

namespace App\Models\World\Quests;

use App\Models\World\World;
use Database\Factories\World\Quests\QuestFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * A quest written for a world. Everything but its key, title and campaign
 * lives in `definition`, whose shape is described in research R2 of the
 * quests feature.
 */
#[Fillable(['world_id', 'campaign_id', 'key', 'title', 'definition'])]
class Quest extends Model
{
    /** @use HasFactory<QuestFactory> */
    use HasFactory;

    /**
     * The id the offerQuestion is judged under. Beat question ids are
     * lowercase letters, digits and dashes, so they can never be this.
     */
    public const OFFER_QUESTION_ID = ':offer';

    protected function casts(): array
    {
        return ['definition' => 'array'];
    }

    public function world(): BelongsTo
    {
        return $this->belongsTo(World::class);
    }

    public function campaign(): BelongsTo
    {
        return $this->belongsTo(Campaign::class);
    }

    public function runs(): HasMany
    {
        return $this->hasMany(WorldSessionQuest::class);
    }

    public function description(): string
    {
        return (string) ($this->definition['description'] ?? '');
    }

    public function startMode(): string
    {
        return $this->definition['start']['mode'] ?? 'auto';
    }

    public function giverId(): ?int
    {
        return $this->startMode() === 'offer' ? (int) $this->definition['start']['giver'] : null;
    }

    /**
     * What the giver checks before offering, when the quest starts by offer.
     *
     * @return ?array<string, mixed>
     */
    public function offerWhen(): ?array
    {
        return $this->startMode() === 'offer' ? ($this->definition['start']['offerWhen'] ?? null) : null;
    }

    public function offerQuestion(): ?string
    {
        $question = $this->startMode() === 'offer' ? trim((string) ($this->definition['start']['offerQuestion'] ?? '')) : '';

        return $question === '' ? null : $question;
    }

    /**
     * Every condition of the definition: how it starts, what the giver checks
     * before offering it, how it ends, and what finishes each beat.
     *
     * @return array<int, array<string, mixed>>
     */
    public function conditions(): array
    {
        return array_values(array_filter([
            $this->definition['start']['when'] ?? null,
            $this->definition['start']['offerWhen'] ?? null,
            $this->definition['complete'] ?? null,
            $this->definition['fail'] ?? null,
            ...array_column($this->beats(), 'when'),
        ]));
    }

    public function isRepeatable(): bool
    {
        return (bool) ($this->definition['repeatable'] ?? false);
    }

    /**
     * @return array<int, array{quest?: string, campaign?: string, outcome: string}>
     */
    public function requirements(): array
    {
        return $this->definition['requires'] ?? [];
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function beats(): array
    {
        return $this->definition['beats'] ?? [];
    }

    /**
     * @return ?array<string, mixed>
     */
    public function beat(string $beatId): ?array
    {
        return collect($this->beats())->firstWhere('id', $beatId);
    }

    /**
     * @return ?array<string, mixed>
     */
    public function question(string $questionId): ?array
    {
        if ($questionId === self::OFFER_QUESTION_ID) {
            return $this->offerQuestion() === null ? null : ['id' => self::OFFER_QUESTION_ID, 'text' => $this->offerQuestion()];
        }

        return collect($this->beats())->flatMap(fn (array $beat) => $beat['questions'] ?? [])->firstWhere('id', $questionId);
    }

    /**
     * @return array{guidance?: string, dimensions: array<int, array{name: string, description?: string}>, tiers?: array<int, string>}
     */
    public function rubric(): array
    {
        return $this->definition['rubric'] ?? ['dimensions' => []];
    }

    /**
     * Who gives the reward once the quest is complete, and what they are told.
     *
     * @return ?array{from: array{resident?: int, object?: array{region: int, object: string}}, prose: string}
     */
    public function reward(): ?array
    {
        return $this->definition['reward'] ?? null;
    }

    /**
     * The world residents the definition names anywhere: its giver, the
     * resident who gives its reward, and those on beats' knowledge, grants
     * and questions.
     *
     * @return array<int, int>
     */
    public function namedResidentIds(): array
    {
        return collect($this->beats())
            ->flatMap(fn (array $beat) => [
                ...collect($beat['knowledge'] ?? [])->pluck('resident'),
                ...collect($beat['grants'] ?? [])->pluck('resident'),
                ...collect($beat['questions'] ?? [])->pluck('residents')->flatten(),
            ])
            ->push($this->giverId())
            ->push($this->reward()['from']['resident'] ?? null)
            ->filter()
            ->map(fn ($id) => (int) $id)
            ->unique()
            ->values()
            ->all();
    }
}
