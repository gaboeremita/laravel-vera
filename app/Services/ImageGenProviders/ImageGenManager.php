<?php

namespace App\Services\ImageGenProviders;

use App\Contracts\ImageGenProvider;
use App\Models\Ai\ImageGenModel;
use App\Services\Ai\ProviderManager;

/**
 * @extends ProviderManager<ImageGenModel, ImageGenProvider>
 */
class ImageGenManager extends ProviderManager
{
    protected function modelClass(): string
    {
        return ImageGenModel::class;
    }

    protected function settingKey(): string
    {
        return 'image_gen_model_id';
    }

    protected function configKey(): string
    {
        return 'ai.image_gen';
    }
}
