<?php

namespace App\Services\AgentLoop;

use App\Contracts\AgentTool;
use App\Contracts\EndsTurn;
use App\Contracts\GivesWholeReply;
use App\Contracts\LlmProvider;
use App\Contracts\RecordsAgentRun;
use App\Contracts\RequiredToFinish;
use App\Contracts\StartsLongTask;
use App\DTOs\LlmResponse;
use App\DTOs\ModelRunResult;
use App\DTOs\RunAllowance;
use App\DTOs\ToolCallRequest;
use App\Enums\RunLimit;
use App\Models\Assistants\Assistant;
use App\Prompts\AgentLoop\FewStepsLeftPrompt;
use App\Prompts\AgentLoop\LimitReachedPrompt;
use App\Prompts\AgentLoop\ReplyWithToolCallsPrompt;
use Illuminate\Support\Facades\Log;

class AgentLoopRunner
{
    private const int FEW_STEPS = 5;

    /**
     * @param  AgentTool[]  $tools
     */
    public function __construct(
        private readonly LlmProvider $provider,
        private readonly array $tools,
        private readonly ToolExecutor $executor = new ToolExecutor,
    ) {}

    /**
     * @param  array<int, array<string, mixed>>  $messages
     * @param  ?ToolCallRequest  $openingCall  runs as the first step, in place of one the model chooses
     */
    public function run(Assistant $assistant, array $messages, RecordsAgentRun $recorder, RunAllowance $allowance = new RunAllowance, ?ToolCallRequest $openingCall = null): ModelRunResult
    {
        $conversationKey = $recorder->providerSessionKey();
        $messages = $allowance->usedSteps === 0 ? $this->withToolUsageInstructions($messages) : $messages;
        $toolDefinitions = $this->toolDefinitions();
        $requiredTool = $this->requiredTool();

        $failures = [];
        $step = $allowance->usedSteps;
        $toolCallsSummary = [];
        $thinkingSteps = [];
        $earlierReplies = [];
        $usage = [];

        try {
            while (($limit = $this->limitReached($step, $failures, $assistant, $allowance)) === null) {
                $response = $openingCall !== null
                    ? new LlmResponse('', toolCalls: [$openingCall])
                    : $this->provider->chat($messages, tools: $toolDefinitions, conversationKey: $conversationKey);
                $openingCall = null;

                if ($response->usage !== null) {
                    $usage[] = $response->usage;
                }

                if (filled($response->thinking)) {
                    $thinkingSteps[] = $response->thinking;
                }

                $response = $this->handedIn($response);

                if ($response->isFinal() && $requiredTool !== null) {
                    if (filled($response->content)) {
                        $earlierReplies[] = $response->content;
                        $messages[] = ['role' => 'assistant', 'content' => $response->content, 'thinking' => $response->thinking];
                    }
                    $messages[] = ['role' => 'user', 'content' => $requiredTool->reminder()];
                    $failures[$requiredTool->name()] = ($failures[$requiredTool->name()] ?? 0) + 1;

                    continue;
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

                $replyIsComplete = filled($response->content) && ! NeededResult::isAmong($response->toolCalls);

                foreach (array_map(NeededResult::removedFrom(...), $response->toolCalls) as $toolCall) {
                    if ($this->limitReached($step, $failures, $assistant, $allowance) !== null) {
                        // Providers refuse a request that leaves a tool call without its result.
                        $messages[] = $this->toolMessage($toolCall, ['error' => 'It did not run, because no steps or no time are left.']);
                        $replyIsComplete = false;

                        continue;
                    }

                    $step++;
                    $recorder->beginToolCall($toolCall->name);

                    try {
                        $result = $this->executor->execute($this->findTool($toolCall->name), $toolCall->arguments);

                        $messages[] = $this->toolMessage($toolCall, [...$result, ...$this->stepsLeft($this->stepLimit($assistant, $allowance) - $step)]);

                        $toolCallsSummary[] = $this->recordToolCall($recorder, $toolCall, result: $result);
                        $replyIsComplete = $replyIsComplete && ! isset($result['error']);
                    } catch (\Throwable $e) {
                        Log::warning('[AgentLoopRunner] Tool call failed', [
                            'tool' => $toolCall->name,
                            'error' => $e->getMessage(),
                        ]);

                        $messages[] = $this->toolMessage($toolCall, ['error' => $e->getMessage(), ...$this->stepsLeft($this->stepLimit($assistant, $allowance) - $step)]);

                        $toolCallsSummary[] = $this->recordToolCall($recorder, $toolCall, error: $e->getMessage());

                        $call = json_encode([$toolCall->name, $toolCall->arguments]);
                        $failures[$call] = ($failures[$call] ?? 0) + 1;
                        $replyIsComplete = false;
                    }
                }

                $closingTool = $this->closingTool();
                if ($closingTool instanceof GivesWholeReply) {
                    return new ModelRunResult($closingTool->closingReply(), $toolCallsSummary, $this->joinThinking([...$thinkingSteps, ...$earlierReplies]), $usage);
                }
                if ($closingTool !== null) {
                    // The closing reply is the text of this step, so what the model wrote next to the call goes with its thinking.
                    if (filled($response->content)) {
                        $thinkingSteps[] = array_pop($earlierReplies);
                    }

                    return new ModelRunResult($this->joinReply($earlierReplies, $closingTool->closingReply()), $toolCallsSummary, $this->joinThinking($thinkingSteps), $usage);
                }
                if ($replyIsComplete) {
                    return new ModelRunResult($this->joinReply($earlierReplies), $toolCallsSummary, $this->joinThinking($thinkingSteps), $usage);
                }
            }

            $summary = $this->requestFinalSummary($messages, $conversationKey, $limit);

            if ($summary->usage !== null) {
                $usage[] = $summary->usage;
            }

            if ($requiredTool !== null) {
                return new ModelRunResult($summary->content, $toolCallsSummary, $this->joinThinking([...$thinkingSteps, ...$earlierReplies]), $usage, limitReached: $limit, messages: $messages);
            }

            return new ModelRunResult($this->joinReply($earlierReplies, $summary->content), $toolCallsSummary, $this->joinThinking($thinkingSteps), $usage, limitReached: $limit, messages: $messages);
        } finally {
            $recorder->endAgentRun();
        }
    }

    /**
     * @param  array<string, int>  $failures  how many times each call failed with the same arguments, or a required tool was left out
     */
    private function limitReached(int $step, array $failures, Assistant $assistant, RunAllowance $allowance): ?RunLimit
    {
        return match (true) {
            $step >= $this->stepLimit($assistant, $allowance) => RunLimit::Steps,
            $allowance->deadline?->isPast() === true => RunLimit::Time,
            max([0, ...array_values($failures)]) >= config('agent.tool_retry_attempts') => RunLimit::Attempts,
            default => null,
        };
    }

    private function stepLimit(Assistant $assistant, RunAllowance $allowance): int
    {
        $limit = (int) data_get($assistant->agent_config, 'step_limit', config('agent.step_limit'));

        $isLongTask = $allowance->isLongTask || array_any($this->tools, fn (AgentTool $tool): bool => $tool instanceof StartsLongTask && $tool->hasStartedLongTask());

        return ($isLongTask ? max($limit, config('agent.long_task_step_limit')) : $limit) + $allowance->extraSteps;
    }

    /**
     * @return array{stepsLeft: int, advice?: string}
     */
    private function stepsLeft(int $steps): array
    {
        return ['stepsLeft' => $steps, ...($steps <= self::FEW_STEPS ? ['advice' => (new FewStepsLeftPrompt)->text()] : [])];
    }

    /**
     * @param  array<string, mixed>  $content
     * @return array{role: string, tool_call_id: string, content: string}
     */
    private function toolMessage(ToolCallRequest $toolCall, array $content): array
    {
        return ['role' => 'tool', 'tool_call_id' => $toolCall->id, 'content' => ToolResultText::of($content)];
    }

    /**
     * @return array{name: string, arguments: array<string, mixed>, result: array<string, mixed>|null, error: string|null}
     */
    private function recordToolCall(RecordsAgentRun $recorder, ToolCallRequest $toolCall, mixed $result = null, ?string $error = null): array
    {
        $entry = [
            'name' => $toolCall->name,
            'arguments' => $toolCall->arguments,
            'result' => $result,
            'error' => $error,
        ];

        $recorder->recordToolCall(['id' => $toolCall->id, ...$entry]);

        return $entry;
    }

    /**
     * A final reply that belongs to a tool becomes a call of that tool, so it
     * is checked and shown like one the model hands in itself.
     */
    private function handedIn(LlmResponse $response): LlmResponse
    {
        if (! $response->isFinal()) {
            return $response;
        }

        foreach ($this->tools as $tool) {
            $arguments = $tool instanceof GivesWholeReply ? $tool->argumentsFor($response->content) : null;

            if ($arguments !== null) {
                return new LlmResponse('', $response->thinking, [ToolCallRequest::fromApp($tool->name(), $arguments)], $response->usage);
            }
        }

        return $response;
    }

    private function closingTool(): ?EndsTurn
    {
        return array_find($this->tools, fn (AgentTool $tool): bool => $tool instanceof EndsTurn && $tool->closingReply() !== null);
    }

    private function requiredTool(): ?RequiredToFinish
    {
        return array_find($this->tools, fn (AgentTool $tool): bool => $tool instanceof RequiredToFinish);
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
        $asksForNeed = $this->requiredTool() === null;

        return array_map(fn (AgentTool $tool) => [
            'name' => $tool->name(),
            'description' => $tool->description(),
            'parameters' => $asksForNeed ? NeededResult::askedIn($tool) : $tool->parameters(),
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
    private function joinReply(array $earlierReplies, string $finalContent = ''): string
    {
        return implode("\n\n", array_filter([...$earlierReplies, $finalContent], 'filled'));
    }

    /**
     * @param  array<int, array<string, mixed>>  $messages
     */
    private function requestFinalSummary(array $messages, ?string $conversationKey, RunLimit $limit): LlmResponse
    {
        $messages[] = [
            'role' => 'user',
            'content' => (new LimitReachedPrompt($limit))->text(),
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
        $instruction = 'You have tools available for this task. Use the tool-calling mechanism provided by the API to call one — never describe a tool call as text or JSON in your reply. Once a tool result has been given back to you, treat that tool as already done, and only call it again if the task genuinely still needs it.';
        $requiredTool = $this->requiredTool();
        $instruction .= $requiredTool !== null
            ? " Finish by calling {$requiredTool->name()}: it is the only way your work is read."
            : ' '.(new ReplyWithToolCallsPrompt)->text();

        if (($messages[0]['role'] ?? null) === 'system' && is_array($messages[0]['content'])) {
            $messages[0]['content'][0]['text'] = trim("{$messages[0]['content'][0]['text']}\n\n{$instruction}");
        } elseif (($messages[0]['role'] ?? null) === 'system') {
            $messages[0]['content'] = trim(($messages[0]['content'] ?? '')."\n\n{$instruction}");
        } else {
            array_unshift($messages, ['role' => 'system', 'content' => $instruction]);
        }

        return $messages;
    }
}
