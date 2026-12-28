<?php

namespace App\Models\Assistants;

use App\Enums\AssistantBody;
use App\Enums\AssistantKind;
use App\Enums\AssistantMode;
use App\Enums\AssistantPortraitType;
use App\Enums\Posture;
use App\Exceptions\PoseChangeRejected;
use App\Models\Archives\Archive;
use App\Models\Conversations\Conversation;
use App\Models\Media\Image;
use App\Models\User;
use App\Models\World\Residents\WorldResident;
use Database\Factories\Assistants\AssistantFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\MorphMany;
use Illuminate\Database\Eloquent\Relations\MorphOne;
use Illuminate\Support\Collection;

#[Fillable(['name', 'slug', 'description', 'prompt', 'opening_message', 'archive_id', 'mode', 'agent_config', 'portrait_type', 'kind', 'sentiment_definitions', 'hovers', 'shimmers', 'shows_sources', 'body'])]
class Assistant extends Model
{
    /** @use HasFactory<AssistantFactory> */
    use HasFactory;

    /**
     * @var array<string, mixed>
     */
    protected $attributes = [
        'body' => 'humanoid',
    ];

    protected function casts(): array
    {
        return [
            'prompt' => 'array',
            'mode' => AssistantMode::class,
            'agent_config' => 'array',
            'portrait_type' => AssistantPortraitType::class,
            'kind' => AssistantKind::class,
            'sentiment_definitions' => 'array',
            'hovers' => 'boolean',
            'shimmers' => 'boolean',
            'shows_sources' => 'boolean',
            'body' => AssistantBody::class,
        ];
    }

    /**
     * The names of the sentiments the assistant holds about the user in a
     * chat outside any world; sentiment_definitions is a list of
     * {name, description}.
     *
     * @return array<int, string>
     */
    public function sentimentNames(): array
    {
        return array_column($this->sentiment_definitions ?? [], 'name');
    }

    public function archive(): BelongsTo
    {
        return $this->belongsTo(Archive::class);
    }

    public function users(): BelongsToMany
    {
        return $this->belongsToMany(User::class)
            ->using(AssistantUser::class)
            ->withTimestamps();
    }

    public function emotions(): HasMany
    {
        return $this->hasMany(Emotion::class)->orderBy('id');
    }

    public function poses(): HasMany
    {
        return $this->hasMany(Pose::class)->orderBy('id');
    }

    public function vrm(): MorphOne
    {
        return $this->morphOne(VrmFile::class, 'vrmable');
    }

    public function cardImage(): MorphOne
    {
        return $this->morphOne(Image::class, 'imageable');
    }

    /**
     * Conversations this assistant started with another party.
     */
    public function ownedConversations(): MorphMany
    {
        return $this->morphMany(Conversation::class, 'owner');
    }

    /**
     * Conversations another party started with this assistant.
     */
    public function receivedConversations(): MorphMany
    {
        return $this->morphMany(Conversation::class, 'counterpart');
    }

    public function worldResidents(): HasMany
    {
        return $this->hasMany(WorldResident::class);
    }

    /**
     * VERA's own tools the user lets them use.
     */
    public function tools(): HasMany
    {
        return $this->hasMany(Tool::class)->withAttributes(['assistant_mcp_server_id' => null]);
    }

    /**
     * Read from the database on every call, because a long-running process
     * keeps one instance while the user changes the tools in the app.
     *
     * @return list<string>
     */
    public function toolNames(): array
    {
        return $this->tools()->orderBy('id')->pluck('name')->all();
    }

    public function hasTool(string $name): bool
    {
        return $this->tools()->where('name', $name)->exists();
    }

    /**
     * Refuses a change to which poses there are, or to their animations, when
     * the body's model carries them.
     *
     * @throws PoseChangeRejected
     */
    public function ensurePosesAreEditable(): void
    {
        if ($this->body->carriesClips()) {
            throw new PoseChangeRejected("This body's poses come from its model's animation clips; upload a new model to change them.");
        }
    }

    /**
     * Refuses a pose or an animation for an assistant that can't play it.
     *
     * @throws PoseChangeRejected
     */
    public function ensureTakesPoses(): void
    {
        $this->ensurePosesAreEditable();

        if ($this->portrait_type !== AssistantPortraitType::Avatar3D) {
            throw new PoseChangeRejected('Poses are only available for 3D avatar assistants.');
        }
    }

    /**
     * The term rule settings, with every value defaulted when unset.
     *
     * @return array{section: ?string, markTerms: bool, swapInvariant: bool, highlightMissing: bool}
     */
    public function termRuleSettings(): array
    {
        $settings = data_get($this->agent_config, 'termRules', []);

        return [
            'section' => $settings['section'] ?? null,
            'markTerms' => (bool) ($settings['markTerms'] ?? false),
            'swapInvariant' => (bool) ($settings['swapInvariant'] ?? false),
            'highlightMissing' => (bool) ($settings['highlightMissing'] ?? false),
        ];
    }

    /**
     * @return array{regular: array<string>, intimate: array<string>}
     */
    public function promptEmotionNames(): array
    {
        return [
            'regular' => $this->emotions()->where('restricted', false)->pluck('name')->toArray(),
            'intimate' => $this->emotions()->where('restricted', true)->pluck('name')->toArray(),
        ];
    }

    /**
     * The poses she can pick in a posture; a pose never changes her posture.
     *
     * @return array{regular: array<int, string>, restricted: array<int, string>}
     */
    public function promptPoseNames(Posture $posture = Posture::Standing): array
    {
        return self::splitRestrictedPoses(
            $this->poses()->where('posture', $posture)->orderBy('id')->get(['name', 'posture', 'restricted'])->filter(fn (Pose $pose) => $pose->isChosen($this->body))
        );
    }

    /**
     * @param  Collection<int, Pose>  $poses
     * @return array{regular: array<int, string>, restricted: array<int, string>}
     */
    public static function splitRestrictedPoses(Collection $poses): array
    {
        [$restricted, $regular] = $poses->partition(fn (Pose $pose) => $pose->restricted);

        return ['regular' => $regular->pluck('name')->unique()->values()->all(), 'restricted' => $restricted->pluck('name')->unique()->values()->all()];
    }

    /**
     * The postures each pose exists in, by pose name, in the order the poses were made.
     *
     * @return array<string, array<int, string>>
     */
    public function posturesByPoseName(): array
    {
        return $this->poses()->orderBy('id')->get(['name', 'posture'])
            ->groupBy('name')
            ->map(fn ($versions) => $versions->map(fn (Pose $pose) => $pose->posture->value)->values()->all())
            ->all();
    }

    /**
     * @return array<int, string>
     */
    public function poseNames(): array
    {
        return $this->poses()->orderBy('id')->pluck('name')->unique()->values()->all();
    }
}
