<?php

namespace App\Services\AgentLoop;

use App\Contracts\AgentTool;
use App\Contracts\EndsTurn;
use App\Contracts\LlmProvider;
use App\DTOs\LlmResponse;
use App\DTOs\ModelRunResult;
use App\DTOs\ToolCallRequest;
use App\Models\Assistants\Assistant;
use App\Models\Conversations\Conversation;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;

class AgentLoopRunner
{
    /**
     * @param  AgentTool[]  $tools
     */
    public function __construct(
        private readonly LlmProvider $provider,
        private readonly array $tools,
    ) {}

    /**
     * @param  array<int, array<string, mixed>>  $messages
     */
    public function run(Assistant $assistant, array $messages, Conversation $conversation, ?string $conversationKey = null): ModelRunResult
    {
        $messages = $this->withToolUsageInstructions($messages);
        $stepLimit = data_get($assistant->agent_config, 'step_limit', config('agent.step_limit'));
        $maxConsecutiveFailures = config('agent.tool_retry_attempts');
        $toolDefinitions = $this->toolDefinitions();

        $consecutiveFailures = 0;
        $step = 0;
        $toolCallsSummary = [];
        $thinkingSteps = [];
        $earlierReplies = [];
        $usage = [];

        try {
            while ($step < $stepLimit) {
                $response = $this->provider->chat($messages, tools: $toolDefinitions, conversationKey: $conversationKey);

                if ($response->usage !== null) {
                    $usage[] = $response->usage;
                }

                if (filled($response->thinking)) {
                    $thinkingSteps[] = $response->thinking;
                }

                if ($response->isFinal()) {
                    return new ModelRunResult($this->joinReply($earlierReplies, $response->content), $toolCallsSummary, $this->joinThinking($thinkingSteps), $usage);
                }

                if (filled($response->content)) {
                    $earlierReplies[] = $response->content;
                }

                $messages[] = [
                    'role' => 'assistant',
                    'content' => $response->content !== '' ? $response->content : null,
                    'thinking' => $response->thinking,
                    'tool_calls' => array_map(fn (ToolCallRequest $call) => [
                        'id' => $call->id,
                        'name' => $call->name,
                        'arguments' => $call->arguments,
                    ], $response->toolCalls),
                ];

                foreach ($response->toolCalls as $toolCall) {
                    $step++;
                    $this->writeProgress($conversation->id, "Calling tool: {$toolCall->name}");

                    try {
                        $result = $this->executeWithRetries($toolCall);
                        $consecutiveFailures = 0;

                        $messages[] = [
                            'role' => 'tool',
                            'tool_call_id' => $toolCall->id,
                            'content' => json_encode($result),
                        ];

                        $toolCallsSummary[] = $this->recordToolCall($conversation, $toolCall, result: $result);
                    } catch (\Throwable $e) {
                        $consecutiveFailures++;

                        Log::warning('[AgentLoopRunner] Tool call failed', [
                            'tool' => $toolCall->name,
                            'error' => $e->getMessage(),
                        ]);

                        $messages[] = [
                            'role' => 'tool',
                            'tool_call_id' => $toolCall->id,
                            'content' => json_encode(['error' => $e->getMessage()]),
                        ];

                        $toolCallsSummary[] = $this->recordToolCall($conversation, $toolCall, error: $e->getMessage());

                        if ($consecutiveFailures >= $maxConsecutiveFailures) {
                            return new ModelRunResult(
                                "I wasn't able to complete this task after a few different attempts — {$e->getMessage()}",
                                $toolCallsSummary,
                                $this->joinThinking($thinkingSteps),
                                $usage,
                            );
                        }
                    }

                    if ($step >= $stepLimit) {
                        break;
                    }
                }

                $closingReply = $this->closingReply();
                if ($closingReply !== null) {
                    return new ModelRunResult($this->joinReply($earlierReplies, $closingReply), $toolCallsSummary, $this->joinThinking($thinkingSteps), $usage);
                }
            }

            $summary = $this->requestFinalSummary($messages, $conversationKey);

            if ($summary->usage !== null) {
                $usage[] = $summary->usage;
            }

            return new ModelRunResult($this->joinReply($earlierReplies, $summary->content), $toolCallsSummary, $this->joinThinking($thinkingSteps), $usage);
        } finally {
            $this->clearProgress($conversation->id);
        }
    }

    /**
     * @return array{name: string, arguments: array<string, mixed>, result: array<string, mixed>|null, error: string|null}
     */
    private function recordToolCall(Conversation $conversation, ToolCallRequest $toolCall, mixed $result = null, ?string $error = null): array
    {
        $entry = [
            'name' => $toolCall->name,
            'arguments' => $toolCall->arguments,
            'result' => $result,
            'error' => $error,
        ];

        $conversation->messages()->create([
            'role' => 'tool_call',
            'tool_calls' => [['id' => $toolCall->id, ...$entry]],
        ]);

        return $entry;
    }

    /**
     * Retries the exact same call up to `agent.tool_retry_attempts` times (FR-012),
     * each attempt bounded by `agent.tool_timeout` (FR-015).
     */
    private function executeWithRetries(ToolCallRequest $toolCall): array
    {
        $tool = $this->findTool($toolCall->name);
        $attempts = $tool->retryAttempts();

        for ($attempt = 1; $attempt <= $attempts; $attempt++) {
            try {
                return $this->executeWithTimeout($tool, $toolCall->arguments);
            } catch (\Throwable $e) {
                if ($attempt === $attempts) {
                    throw $e;
                }
            }
        }

        throw new \RuntimeException('Unreachable.');
    }

    /**
     * @param  array<string, mixed>  $arguments
     */
    private function executeWithTimeout(AgentTool $tool, array $arguments): array
    {
        $timeout = $tool->timeoutSeconds();

        if (! function_exists('pcntl_alarm') || ! function_exists('pcntl_signal') || ! function_exists('pcntl_async_signals') || ! function_exists('pcntl_signal_get_handler')) {
            throw new \RuntimeException('Tool call timeout enforcement requires the pcntl extension.');
        }

        $previousHandler = pcntl_signal_get_handler(SIGALRM);

        pcntl_async_signals(true);
        pcntl_signal(SIGALRM, function () use ($timeout): never {
            throw new \RuntimeException("Tool call timed out after {$timeout} seconds.");
        });
        pcntl_alarm($timeout);

        try {
            return $tool->handle($arguments);
        } finally {
            pcntl_alarm(0);
            pcntl_signal(SIGALRM, $previousHandler);
        }
    }

    /**
     * The reply of the tool that ended the turn, or null when none did.
     */
    private function closingReply(): ?string
    {
        foreach ($this->tools as $tool) {
            if ($tool instanceof EndsTurn && $tool->closingReply() !== null) {
                return $tool->closingReply();
            }
        }

        return null;
    }

    private function findTool(string $name): AgentTool
    {
        foreach ($this->tools as $tool) {
            if ($tool->name() === $name) {
                return $tool;
            }
        }

        throw new \RuntimeException("Unknown tool requested: {$name}");
    }

    /**
     * @return array<int, array{name: string, description: string, parameters: array<string, mixed>}>
     */
    private function toolDefinitions(): array
    {
        return array_map(fn (AgentTool $tool) => [
            'name' => $tool->name(),
            'description' => $tool->description(),
            'parameters' => $tool->parameters(),
        ], $this->tools);
    }

    /**
     * @param  array<int, string>  $thinkingSteps
     */
    private function joinThinking(array $thinkingSteps): ?string
    {
        return $thinkingSteps === [] ? null : implode("\n\n", $thinkingSteps);
    }

    /**
     * @param  array<int, string>  $earlierReplies
     */
    private function joinReply(array $earlierReplies, string $finalContent): string
    {
        $unrepeated = array_filter(array_unique($earlierReplies), fn (string $reply) => ! str_contains($finalContent, trim($reply)));

        return implode("\n\n", array_filter([...$unrepeated, $finalContent], 'filled'));
    }

    /**
     * @param  array<int, array<string, mixed>>  $messages
     */
    private function requestFinalSummary(array $messages, ?string $conversationKey): LlmResponse
    {
        $messages[] = [
            'role' => 'user',
            'content' => "You've reached the maximum number of steps allowed for this task. Summarize what you've found or accomplished so far, and explain what's left undone.",
        ];

        return $this->provider->chat($messages, conversationKey: $conversationKey);
    }

    /**
     * Unlike a plain chat() call, every request in this loop carries the same $tools
     * definitions — including the turn immediately after a tool result comes back,
     * where the model is only expected to answer in natural language. Nothing else
     * in the prompt says so; without it, a model can (and in practice does) treat an
     * already-executed tool result as still needing a call, and describe one as text
     * instead of either using the real tool-calling channel or just answering.
     *
     * @param  array<int, array<string, mixed>>  $messages
     * @return array<int, array<string, mixed>>
     */
    private function withToolUsageInstructions(array $messages): array
    {
        $instruction = 'You have tools available for this task. Use the tool-calling mechanism provided by the API to call one — never describe a tool call as text or JSON in your reply. Once a tool result has been given back to you, treat that tool as already done: respond to the user in natural language, and only call a tool again if the task genuinely still needs it. Text you write alongside a tool call is shown to the user as the start of your reply: write there only what belongs in the answer, and continue from it in your final answer.';

        if (($messages[0]['role'] ?? null) === 'system' && is_array($messages[0]['content'])) {
            $messages[0]['content'][0]['text'] = trim("{$messages[0]['content'][0]['text']}\n\n{$instruction}");
        } elseif (($messages[0]['role'] ?? null) === 'system') {
            $messages[0]['content'] = trim(($messages[0]['content'] ?? '')."\n\n{$instruction}");
        } else {
            array_unshift($messages, ['role' => 'system', 'content' => $instruction]);
        }

        return $messages;
    }

    private function writeProgress(int $conversationId, string $status): void
    {
        Cache::put("agent-progress:{$conversationId}", $status, config('agent.progress_cache_ttl'));
    }

    private function clearProgress(int $conversationId): void
    {
        Cache::forget("agent-progress:{$conversationId}");
    }
}
