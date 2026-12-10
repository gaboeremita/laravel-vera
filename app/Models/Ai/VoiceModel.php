<?php

namespace App\Models\Ai;

use Database\Factories\Ai\VoiceModelFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['provider_id', 'name', 'endpoint', 'voices', 'config', 'prompt'])]
class VoiceModel extends ProviderModel
{
    /** @use HasFactory<VoiceModelFactory> */
    use HasFactory;

    protected $attributes = [
        'voices' => '[]',
        'config' => '[]',
    ];

    protected function casts(): array
    {
        return [
            ...parent::casts(),
            'voices' => 'array',
            'prompt' => 'array',
        ];
    }

    public function provider(): BelongsTo
    {
        return $this->belongsTo(VoiceProvider::class, 'provider_id');
    }
}
