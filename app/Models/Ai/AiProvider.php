<?php

namespace App\Models\Ai;

use App\Enums\AiProviderFormat;
use Database\Factories\Ai\AiProviderFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['user_id', 'name', 'url', 'api_key', 'prompt', 'config_schema', 'format'])]
class AiProvider extends Provider
{
    /** @use HasFactory<AiProviderFactory> */
    use HasFactory;

    protected function casts(): array
    {
        return [
            ...parent::casts(),
            'config_schema' => 'array',
            'format' => AiProviderFormat::class,
        ];
    }

    public function models(): HasMany
    {
        return $this->hasMany(AiModel::class, 'provider_id');
    }
}
