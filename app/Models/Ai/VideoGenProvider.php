<?php

namespace App\Models\Ai;

use App\Enums\VideoGenProviderFormat;
use Database\Factories\Ai\VideoGenProviderFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['user_id', 'name', 'url', 'api_key', 'prompt', 'config_schema', 'format'])]
class VideoGenProvider extends Provider
{
    /** @use HasFactory<VideoGenProviderFactory> */
    use HasFactory;

    protected function casts(): array
    {
        return [
            ...parent::casts(),
            'config_schema' => 'array',
            'format' => VideoGenProviderFormat::class,
        ];
    }

    public function models(): HasMany
    {
        return $this->hasMany(VideoGenModel::class, 'provider_id');
    }
}
