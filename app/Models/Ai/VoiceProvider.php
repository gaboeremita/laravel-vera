<?php

namespace App\Models\Ai;

use App\Enums\VoiceProviderFormat;
use Database\Factories\Ai\VoiceProviderFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['user_id', 'name', 'url', 'api_key', 'format', 'instructions', 'prompt'])]
class VoiceProvider extends Provider
{
    /** @use HasFactory<VoiceProviderFactory> */
    use HasFactory;

    protected function casts(): array
    {
        return [
            ...parent::casts(),
            'format' => VoiceProviderFormat::class,
            'prompt' => 'array',
        ];
    }

    public function models(): HasMany
    {
        return $this->hasMany(VoiceModel::class, 'provider_id');
    }
}
