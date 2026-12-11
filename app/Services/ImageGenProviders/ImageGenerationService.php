<?php

namespace App\Services\ImageGenProviders;

use App\Exceptions\ProviderFailed;
use App\Models\Assistants\AssistantUser;
use App\Models\Conversations\Conversation;

class ImageGenerationService
{
    public function __construct(
        private readonly ImageGenManager $imageGenManager,
        private readonly ImageGenPromptEnhancer $promptEnhancer,
    ) {}

    /**
     * @return array{enhancedPrompt: string, imageData: string}
     *
     * @throws ProviderFailed|\InvalidArgumentException if enhancement or generation fails
     */
    public function generate(AssistantUser $assistantUser, Conversation $conversation, string $rawPrompt): array
    {
        $imageGenModel = $this->imageGenManager->selectedModel($assistantUser);

        $enhancedPrompt = $this->promptEnhancer->enhance($rawPrompt, $assistantUser, $conversation, $imageGenModel);

        $result = $this->imageGenManager->forModel($imageGenModel)->generate($enhancedPrompt);

        return [
            'enhancedPrompt' => $enhancedPrompt,
            'imageData' => $result->imageData,
        ];
    }

    public function isAvailableFor(AssistantUser $assistantUser): bool
    {
        try {
            $this->imageGenManager->forAssistantUser($assistantUser);

            return true;
        } catch (\InvalidArgumentException) {
            return false;
        }
    }

    public function resolveTimeoutFor(AssistantUser $assistantUser): int
    {
        $imageGenModel = $this->imageGenManager->selectedModel($assistantUser);

        return $imageGenModel?->config['timeout'] ?? config('ai.image_gen.timeout');
    }
}
