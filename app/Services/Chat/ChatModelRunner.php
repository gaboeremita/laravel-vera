<?php

namespace App\Services\Chat;

use App\Contracts\AgentTool;
use App\DTOs\ModelRunResult;
use App\Exceptions\ChatProviderFailed;
use App\Models\Ai\AiModel;
use App\Models\Assistants\Assistant;
use App\Models\Conversations\Conversation;
use App\Services\AgentLoop\AgentLoopRunner;
use App\Services\LlmProviders\LlmManager;
use RuntimeException;

class ChatModelRunner
{
    public function __construct(private readonly LlmManager $llmManager) {}

    /**
     * Gets the assistant's reply: a single request when there are no tools,
     * the agent loop when there are.
     *
     * @param  array<int, array<string, mixed>>  $messages
     * @param  AgentTool[]  $tools
     * @param  array<string, mixed>  $options  passed to every request, such as what the voice provider needs
     *
     * @throws ChatProviderFailed
     */
    public function run(Assistant $assistant, ?AiModel $aiModel, array $messages, Conversation $conversation, array $tools = [], array $options = []): ModelRunResult
    {
        try {
            $llm = $this->llmManager->forModel($aiModel);

            if ($tools !== []) {
                return (new AgentLoopRunner($llm, $tools))->run(
                    assistant: $assistant,
                    messages: $messages,
                    conversation: $conversation,
                    conversationKey: $conversation->providerSessionKey(),
                    options: $options,
                );
            }

            $response = $llm->chat(messages: $messages, options: $options, conversationKey: $conversation->providerSessionKey());
        } catch (RuntimeException $e) {
            throw ChatProviderFailed::from($e);
        }

        return new ModelRunResult($response->content, null, $response->thinking, $response->usage !== null ? [$response->usage] : []);
    }
}
