<?php

namespace App\Actions\Assistants;

use App\Actions\CleanSvg;
use App\Actions\StoreUploadedFile;
use App\Enums\BrandLogo;
use App\Exceptions\SvgRejected;
use App\Models\Assistants\AssistantUser;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Arr;

class SaveBranding
{
    public function __construct(
        private readonly CleanSvg $cleanSvg,
        private readonly StoreUploadedFile $storeUploadedFile,
    ) {}

    /**
     * Saves the given branding and leaves the rest as it is. A logo given as
     * null is deleted. Nothing is saved when one of the SVGs is refused.
     *
     * @param  array{name?: ?string, mainColor?: ?string, secondColor?: ?string, thirdColor?: ?string, logos?: array<value-of<BrandLogo>, ?UploadedFile>}  $branding
     *
     * @throws SvgRejected
     */
    public function handle(AssistantUser $assistantUser, array $branding): void
    {
        $logos = $branding['logos'] ?? [];

        foreach (array_filter($logos) as $file) {
            if ($file->getMimeType() === 'image/svg+xml') {
                $this->cleanSvg->handle($file);
            }
        }

        $settings = $assistantUser->saveSettings([
            'branding' => [...$assistantUser->setting('branding', []), ...Arr::except($branding, 'logos')],
        ]);

        foreach ($logos as $type => $file) {
            $relation = $settings->brandLogo(BrandLogo::from($type));

            if ($file !== null) {
                $this->storeUploadedFile->handle($relation, $file, "branding/{$settings->id}");
            } elseif ($stored = $relation->first()) {
                $this->storeUploadedFile->delete($stored);
            }
        }
    }
}
