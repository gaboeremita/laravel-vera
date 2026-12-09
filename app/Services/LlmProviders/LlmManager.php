<?php

namespace App\Services\LlmProviders;

use App\Contracts\LlmProvider;
use App\Models\Ai\AiModel;
use App\Services\Ai\ProviderManager;

/**
 * @extends ProviderManager<AiModel, LlmProvider>
 */
class LlmManager extends ProviderManager
{
    protected function modelClass(): string
    {
        return AiModel::class;
    }

    protected function settingKey(): string
    {
        return 'ai_model_id';
    }

    protected function configKey(): string
    {
        return 'ai.default';
    }

    protected function fallbackAttributes(array $config): array
    {
        $settings = $config['config'];

        return [
            'thinking_key' => $settings['thinking_key'],
            'config' => ['version' => $settings['version']],
            'additional_config' => array_filter(['max_tokens' => $settings['max_tokens']]),
        ];
    }
}
