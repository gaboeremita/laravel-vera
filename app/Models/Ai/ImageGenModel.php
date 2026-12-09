<?php

namespace App\Models\Ai;

use Database\Factories\Ai\ImageGenModelFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['provider_id', 'name', 'endpoint', 'prompt', 'config', 'additional_config'])]
class ImageGenModel extends ProviderModel
{
    /** @use HasFactory<ImageGenModelFactory> */
    use HasFactory;

    protected function casts(): array
    {
        return [
            ...parent::casts(),
            'additional_config' => 'array',
        ];
    }

    public function provider(): BelongsTo
    {
        return $this->belongsTo(ImageGenProvider::class, 'provider_id');
    }
}
