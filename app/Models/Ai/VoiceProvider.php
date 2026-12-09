<?php

namespace App\Models\Ai;

use App\Enums\VoiceProviderFormat;
use App\Models\User;
use Database\Factories\Ai\VoiceProviderFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['user_id', 'name', 'url', 'api_key', 'format', 'instructions', 'prompt'])]
class VoiceProvider extends Model
{
    /** @use HasFactory<VoiceProviderFactory> */
    use HasFactory;

    protected $hidden = ['api_key'];

    protected $appends = ['has_key'];

    protected function hasKey(): Attribute
    {
        return Attribute::get(fn () => ! empty($this->api_key));
    }

    protected function casts(): array
    {
        return [
            'api_key' => 'encrypted',
            'format' => VoiceProviderFormat::class,
            'prompt' => 'array',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function models(): HasMany
    {
        return $this->hasMany(VoiceModel::class, 'provider_id');
    }
}
