<?php

namespace App\Services\LlmProviders;

use App\Contracts\LlmProvider;
use App\Models\Ai\AiModel;
use App\Models\Assistants\AssistantUser;
use App\Services\Ai\ProviderManager;

/**
 * @extends ProviderManager<AiModel, LlmProvider>
 */
class LlmManager extends ProviderManager
{
    /**
     * The model the user picked for the easy tasks of the assistant's subagents, if any.
     */
    public function easyTasksModel(AssistantUser $assistantUser): ?AiModel
    {
        return $this->modelInSetting($assistantUser, 'easy_tasks_model_id');
    }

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
