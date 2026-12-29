<?php

namespace App\Models\Archives;

use App\Models\Ai\AiModel;
use App\Models\Assistants\Assistant;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Archive extends Model
{
    use HasFactory;

    protected $table = 'archives';

    protected $fillable = [
        'name',
        'description',
        'retrieval_limit',
        'user_id',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function entries(): HasMany
    {
        return $this->hasMany(ArchiveEntry::class);
    }

    public function documents(): HasMany
    {
        return $this->hasMany(Document::class);
    }

    /**
     * The model that writes entries from its documents.
     */
    public function draftingModel(): BelongsTo
    {
        return $this->belongsTo(AiModel::class, 'drafting_model_id');
    }

    /**
     * @return list<string> the names of the tags its entries have
     */
    public function tagNames(): array
    {
        return $this->entries()->select('id')->with('tags')->get()->flatMap->tags->pluck('name')->unique()->sort()->values()->all();
    }

    public function assistants(): HasMany
    {
        return $this->hasMany(Assistant::class);
    }
}
