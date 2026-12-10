<?php

namespace App\Services\ImageGenProviders;

use App\Actions\ComposeGenerationRequest;
use App\Exceptions\ProviderFailed;
use App\Models\Ai\ImageGenModel;
use App\Models\Assistants\AssistantUser;
use App\Models\Conversations\Conversation;
use App\Services\LlmProviders\LlmManager;
use Illuminate\Support\Facades\Log;

class ImageGenPromptEnhancer
{
    private const TASK_INSTRUCTION = <<<'PROMPT'
        Your task right now is different from a normal in-character reply: using everything above about who you are, the current scene, and the recent conversation, translate the request below into a single detailed, concrete prompt for an image generation model.
        Describe subject, appearance, setting, composition, lighting, and style concretely, staying consistent with the established persona and what is actually happening in the conversation right now.
        A request to depict "you", "yourself", or addressed to you with a nickname or term of endearment means: generate an image of yourself, as described above. Terms of endearment used to address you are not the image subject.
        Respond with the enhanced image prompt only. No in-character reply, no preamble, no explanation.
        PROMPT;

    public function __construct(
        private readonly LlmManager $llmManager,
        private readonly ComposeGenerationRequest $composeGenerationRequest,
    ) {}

    /**
     * @throws ProviderFailed if the underlying LLM request fails
     */
    public function enhance(string $rawPrompt, AssistantUser $assistantUser, Conversation $conversation, ?ImageGenModel $imageGenModel = null): string
    {
        $response = $this->llmManager->forAssistantUser($assistantUser)->chat(
            messages: $this->composeGenerationRequest->handle($assistantUser, $conversation, self::TASK_INSTRUCTION, $rawPrompt, $imageGenModel),
        );
        $prompt = trim($response->content);

        if ($prompt === '') {
            Log::warning('The image description came back empty; using the request as written.', ['conversation_id' => $conversation->id]);

            return $rawPrompt;
        }

        return $prompt;
    }
}
