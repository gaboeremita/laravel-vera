<?php

namespace App\Services\Chat;

use App\Contracts\AgentTool;
use App\Contracts\GivenByProvider;
use App\Contracts\HearsAnswer;
use App\Contracts\RecordsAgentRun;
use App\DTOs\ModelRunResult;
use App\DTOs\RunAllowance;
use App\DTOs\ToolCallRequest;
use App\Exceptions\ProviderFailed;
use App\Models\Ai\AiModel;
use App\Models\Assistants\Assistant;
use App\Services\AgentLoop\AgentLoopRunner;
use App\Services\LlmProviders\LlmManager;

class ChatModelRunner
{
    public function __construct(private readonly LlmManager $llmManager) {}

    /**
     * Gets the assistant's reply: a single request when there are no tools,
     * the agent loop when there are. They only get the tools the user picked for them.
     *
     * @param  array<int, array<string, mixed>>  $messages
     * @param  AgentTool[]  $tools
     * @param  ?HearsAnswer  $listener  hears every answer of the model as it is written
     *
     * @throws ProviderFailed
     */
    public function run(Assistant $assistant, ?AiModel $aiModel, array $messages, RecordsAgentRun $recorder, array $tools = [], RunAllowance $allowance = new RunAllowance, ?ToolCallRequest $openingCall = null, ?HearsAnswer $listener = null): ModelRunResult
    {
        $llm = $this->llmManager->forModel($aiModel);
        $llm = $listener === null ? $llm : $llm->streamingTo($listener);
        $tools = $this->pickedFor($assistant, $tools);

        if ($tools !== []) {
            return (new AgentLoopRunner($llm, $tools))->run(
                assistant: $assistant,
                messages: $messages,
                recorder: $recorder,
                allowance: $allowance,
                openingCall: $openingCall,
            );
        }

        $response = $llm->chat(messages: $messages, conversationKey: $recorder->providerSessionKey());

        return new ModelRunResult($response->content, null, $response->thinking, $response->usage !== null ? [$response->usage] : []);
    }

    /**
     * @param  AgentTool[]  $tools
     * @return list<AgentTool>
     */
    private function pickedFor(Assistant $assistant, array $tools): array
    {
        if ($tools === []) {
            return [];
        }

        $picked = $assistant->toolNames();

        return array_values(array_filter($tools, fn (AgentTool $tool): bool => $tool instanceof GivenByProvider || in_array($tool->name(), $picked, true)));
    }
}
