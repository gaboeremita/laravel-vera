<?php

namespace App\Models\Assistants;

use App\Models\Concerns\HasNormalizedBlendshapes;
use App\Models\Media\Image;
use App\Models\Media\Video;
use Database\Factories\Assistants\EmotionFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\MorphOne;

class Emotion extends Model
{
    /** @use HasFactory<EmotionFactory> */
    use HasFactory, HasNormalizedBlendshapes;

    protected $fillable = [
        'name',
        'restricted',
        'vrm_blendshapes',
    ];

    protected function casts(): array
    {
        return [
            'vrm_blendshapes' => 'array',
        ];
    }

    public function image(): MorphOne
    {
        return $this->morphOne(Image::class, 'imageable');
    }

    public function video(): MorphOne
    {
        return $this->morphOne(Video::class, 'videoable');
    }

    public function assistant(): BelongsTo
    {
        return $this->belongsTo(Assistant::class);
    }
}
