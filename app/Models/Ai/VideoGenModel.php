<?php

namespace App\Models\Ai;

use Database\Factories\Ai\VideoGenModelFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['provider_id', 'name', 'endpoint', 'prompt', 'config', 'additional_config'])]
class VideoGenModel extends ProviderModel
{
    /** @use HasFactory<VideoGenModelFactory> */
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
        return $this->belongsTo(VideoGenProvider::class, 'provider_id');
    }
}
