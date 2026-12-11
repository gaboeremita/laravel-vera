<?php

namespace App\Models\Ai;

use App\Enums\ImageGenProviderFormat;
use Database\Factories\Ai\ImageGenProviderFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['user_id', 'name', 'url', 'api_key', 'prompt', 'config_schema', 'format'])]
class ImageGenProvider extends Provider
{
    /** @use HasFactory<ImageGenProviderFactory> */
    use HasFactory;

    protected function casts(): array
    {
        return [
            ...parent::casts(),
            'config_schema' => 'array',
            'format' => ImageGenProviderFormat::class,
        ];
    }

    public function models(): HasMany
    {
        return $this->hasMany(ImageGenModel::class, 'provider_id');
    }
}
