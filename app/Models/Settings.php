<?php

namespace App\Models;

use App\Enums\BrandLogo;
use App\Models\Assistants\Assistant;
use App\Models\Media\Image;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\MorphMany;
use Illuminate\Database\Eloquent\Relations\MorphOne;

#[Fillable(['user_id', 'data', 'assistant_id'])]
class Settings extends Model
{
    protected function casts(): array
    {
        return [
            'data' => 'array',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function assistant(): BelongsTo
    {
        return $this->belongsTo(Assistant::class);
    }

    public function brandLogos(): MorphMany
    {
        return $this->morphMany(Image::class, 'imageable')->whereIn('role', BrandLogo::cases());
    }

    public function brandLogo(BrandLogo $logo): MorphOne
    {
        return $this->morphOne(Image::class, 'imageable')->withAttributes(['role' => $logo->value]);
    }

    /**
     * What the user sees while the assistant writes it, which is everything until they choose.
     *
     * @return array{thinking: bool, replies: bool}
     */
    public function streaming(): array
    {
        $streaming = $this->data['streaming'] ?? [];

        return [
            'thinking' => (bool) ($streaming['thinking'] ?? true),
            'replies' => (bool) ($streaming['replies'] ?? true),
        ];
    }

    /**
     * The company the assistant works for, with null for whatever isn't set.
     *
     * @return array{name: ?string, mainColor: ?string, secondColor: ?string, thirdColor: ?string, logos: array<value-of<BrandLogo>, ?string>}
     */
    public function branding(): array
    {
        $branding = $this->data['branding'] ?? [];
        $logos = $this->brandLogos()->get()->keyBy('role');

        return [
            'name' => $branding['name'] ?? null,
            'mainColor' => $branding['mainColor'] ?? null,
            'secondColor' => $branding['secondColor'] ?? null,
            'thirdColor' => $branding['thirdColor'] ?? null,
            'logos' => collect(BrandLogo::cases())
                ->mapWithKeys(fn (BrandLogo $logo): array => [$logo->value => $logos->get($logo->value)?->url])
                ->all(),
        ];
    }
}
