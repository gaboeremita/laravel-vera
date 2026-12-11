<?php

namespace App\Services\TtsProviders;

use App\Contracts\TtsProvider;
use App\Models\Ai\VoiceModel;
use App\Models\Assistants\AssistantUser;
use App\Services\Ai\ProviderManager;

/**
 * @extends ProviderManager<VoiceModel, TtsProvider>
 */
class TtsManager extends ProviderManager
{
    /**
     * The voice chosen for the assistant. A voice belongs to the model it was
     * chosen with, so it is left out when that model no longer exists.
     */
    public function selectedVoice(AssistantUser $assistantUser, ?VoiceModel $selectedModel): ?string
    {
        if ($selectedModel === null && $assistantUser->setting($this->settingKey()) !== null) {
            return null;
        }

        return $assistantUser->setting('tts_voice');
    }

    protected function modelClass(): string
    {
        return VoiceModel::class;
    }

    protected function settingKey(): string
    {
        return 'tts_model_id';
    }

    protected function configKey(): string
    {
        return 'ai.tts';
    }

    protected function fallbackAttributes(array $config): array
    {
        return [
            ...parent::fallbackAttributes($config),
            'voices' => array_filter([$config['voice']]),
        ];
    }
}
