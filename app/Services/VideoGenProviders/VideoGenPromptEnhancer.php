<?php

namespace App\Services\VideoGenProviders;

use App\Actions\ComposeGenerationRequest;
use App\Exceptions\ProviderFailed;
use App\Models\Ai\VideoGenModel;
use App\Models\Assistants\AssistantUser;
use App\Models\Conversations\Conversation;
use App\Services\LlmProviders\LlmManager;
use Illuminate\Support\Facades\Log;

class VideoGenPromptEnhancer
{
    private const TASK_INSTRUCTION = <<<'PROMPT'
        #INSTRUCTIONS:
        Your task right now is different from a normal in-character reply: using everything before about who you are, the current scene, and the recent conversation, translate the request into a single detailed, concrete prompt for a video generation model.
        Describe subject, appearance, setting, motion, camera movement, lighting, and style concretely, staying consistent with the established persona and what is actually happening in the conversation right now.
        A request to depict "you", "yourself", or addressed to you: generate a video of yourself, as described before. The subject is what the request asks to see.
        Reply with exactly one JSON object and nothing else, in this shape: {"description": string, "duration": integer or null, "aspect_ratio": string or null, "generate_audio": boolean or null}.
        "description" holds the video prompt. "duration" holds the length in seconds the request asks for, "aspect_ratio" the shape it asks for (for example "9:16" for vertical, "16:9" for widescreen, "1:1" for square), and "generate_audio" whether it asks for sound. Each of these three is null when the request leaves it open.
        PROMPT;

    public function __construct(
        private readonly LlmManager $llmManager,
        private readonly ComposeGenerationRequest $composeGenerationRequest,
    ) {}

    /**
     * @return array{description: string, duration: ?int, aspectRatio: ?string, generateAudio: ?bool}
     *
     * @throws ProviderFailed if the underlying LLM request fails
     */
    public function enhance(string $rawPrompt, AssistantUser $assistantUser, Conversation $conversation, ?VideoGenModel $videoGenModel = null): array
    {
        $response = $this->llmManager->forAssistantUser($assistantUser)->chat(
            messages: $this->composeGenerationRequest->handle($assistantUser, $conversation, self::TASK_INSTRUCTION, $rawPrompt, $videoGenModel),
        );

        return $this->parse(trim($response->content), $rawPrompt);
    }

    /**
     * @return array{description: string, duration: ?int, aspectRatio: ?string, generateAudio: ?bool}
     */
    private function parse(string $reply, string $rawPrompt): array
    {
        $json = preg_replace('/^```(?:json)?\s*|\s*```$/', '', $reply);
        $decoded = json_decode($json, true);

        if (! is_array($decoded) || ! is_string($decoded['description'] ?? null) || trim($decoded['description']) === '') {
            Log::warning('Video description reply was not the expected JSON; using it as the description.', ['reply' => $reply]);

            return ['description' => $reply ?: $rawPrompt, 'duration' => null, 'aspectRatio' => null, 'generateAudio' => null];
        }

        return [
            'description' => trim($decoded['description']),
            'duration' => is_numeric($decoded['duration'] ?? null) ? (int) $decoded['duration'] : null,
            'aspectRatio' => is_string($decoded['aspect_ratio'] ?? null) ? $decoded['aspect_ratio'] : null,
            'generateAudio' => is_bool($decoded['generate_audio'] ?? null) ? $decoded['generate_audio'] : null,
        ];
    }
}
