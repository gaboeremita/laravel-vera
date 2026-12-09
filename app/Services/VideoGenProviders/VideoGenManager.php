<?php

namespace App\Services\VideoGenProviders;

use App\Contracts\VideoGenProvider;
use App\Models\Ai\VideoGenModel;
use App\Services\Ai\ProviderManager;

/**
 * @extends ProviderManager<VideoGenModel, VideoGenProvider>
 */
class VideoGenManager extends ProviderManager
{
    protected function modelClass(): string
    {
        return VideoGenModel::class;
    }

    protected function settingKey(): string
    {
        return 'video_gen_model_id';
    }

    protected function configKey(): string
    {
        return 'ai.video_gen';
    }

    /**
     * The address has a default, so only a model shows that video is set up.
     */
    protected function isConfigured(array $config): bool
    {
        return parent::isConfigured($config) && filled($config['model'] ?? null);
    }
}
