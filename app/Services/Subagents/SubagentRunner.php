<?php

namespace App\Services\Subagents;

use App\Actions\Archives\RetrieveForAnswer;
use App\Actions\Conversations\ComposeChatRequest;
use App\Contracts\AgentTool;
use App\Directors\PromptDirector;
use App\DTOs\ModelRunResult;
use App\DTOs\RunAllowance;
use App\Enums\SubagentStatus;
use App\Enums\TurnSection;
use App\Events\SubagentPaused;
use App\Exceptions\SubagentStopped;
use App\Models\Ai\AiModel;
use App\Models\Assistants\Assistant;
use App\Models\Conversations\Conversation;
use App\Models\Conversations\Subagent;
use App\Prompts\AgentLoop\GoOnPrompt;
use App\Prompts\Programs\SharedProgramsPrompt;
use App\Services\AgentLoop\Tools\BasicCalculatorTool;
use App\Services\AgentLoop\Tools\DeliverFindingsTool;
use App\Services\AgentLoop\Tools\GetCurrentDatetimeTool;
use App\Services\AgentLoop\Tools\RunProgramTool;
use App\Services\Chat\ChatModelRunner;
use App\Services\Chat\Prompt\McpServersPrompt;
use App\Services\Chat\Tools\ArchiveTools;
use App\Services\Chat\Tools\McpTools;
use App\Services\Chat\Tools\ProgramTools;
use App\Services\Chat\Tools\SkillTools;
use RuntimeException;

/**
 * Has a subagent do its task: with its own instructions and context, and only
 * those of the assistant's tools that read.
 */
class SubagentRunner
{
    public function __construct(
        private readonly RetrieveForAnswer $retrieveForAnswer,
        private readonly McpServersPrompt $mcpServersPrompt,
        private readonly McpTools $mcpTools,
        private readonly ProgramTools $programTools,
        private readonly SkillTools $skillTools,
        private readonly ArchiveTools $archiveTools,
        private readonly ComposeChatRequest $composeChatRequest,
        private readonly ChatModelRunner $modelRunner,
    ) {}

    public function run(Subagent $subagent): void
    {
        if (! $subagent->moveTo(SubagentStatus::Working)) {
            return;
        }

        $conversation = $subagent->message->conversation;
        $sharedPrograms = $conversation->programsSharedSince($subagent->message);
        $assistant = $conversation->assistantUser()->assistant;
        $aiModel = $subagent->aiModel ?? throw new RuntimeException('The model it was going to use no longer exists.');

        try {
            $result = $this->modelRunner->run(
                $assistant,
                $aiModel,
                $subagent->messages === null
                    ? $this->firstMessages($subagent, $assistant, $aiModel, $sharedPrograms)
                    : [...$subagent->messages, ['role' => 'user', 'content' => (new GoOnPrompt)->text()]],
                $subagent,
                $this->tools($assistant, $conversation, $sharedPrograms),
                new RunAllowance(
                    isLongTask: true,
                    usedSteps: count($subagent->tool_calls),
                    extraSteps: $subagent->extra_steps,
                    deadline: now()->addSeconds(config('agent.subagent_timeout')),
                ),
            );
        } catch (SubagentStopped) {
            return;
        }

        $usage = [...($subagent->usage ?? []), ...$result->usage];

        if ($result->limitReached !== null) {
            $this->pause($subagent, $result, $usage);

            return;
        }

        $subagent->moveTo(SubagentStatus::Done, ['findings' => $result->content, 'usage' => $usage]);
    }

    /**
     * Keeps what it has and what it can go on from, for the user to decide.
     *
     * @param  array<int, array<string, mixed>>  $usage
     */
    private function pause(Subagent $subagent, ModelRunResult $result, array $usage): void
    {
        $hasPaused = $subagent->moveTo(SubagentStatus::Paused, [
            'findings' => $result->content,
            'usage' => $usage,
            'messages' => $result->messages,
            'limit_reached' => $result->limitReached,
        ]);

        if ($hasPaused) {
            SubagentPaused::dispatch($subagent);
        }
    }

    /**
     * @param  list<array{arguments: array<string, mixed>, result: array<string, mixed>}>  $sharedPrograms
     * @return array<int, array<string, mixed>>
     */
    private function firstMessages(Subagent $subagent, Assistant $assistant, AiModel $aiModel, array $sharedPrograms): array
    {
        $director = (new PromptDirector(['instructions' => $subagent->kind->instructions()->text()]))
            ->withModelPrompts($aiModel)
            ->withRetrieval($this->retrieveForAnswer->handle($assistant, $subagent->task, $subagent, $assistant->shows_sources))
            ->addToTurn(TurnSection::CurrentState, 'today', now()->format('l, j F Y'));
        if ($assistant->shows_sources) {
            $director->citingSources();
        }
        $this->mcpServersPrompt->describe($assistant, $director);

        return $this->composeChatRequest->handle($director->build(), [], ['role' => 'user', 'content' => trim("{$subagent->task}\n\n".(new SharedProgramsPrompt($sharedPrograms))->text())]);
    }

    /**
     * An assistant that can run programs has its subagents reach the data through them.
     *
     * @param  list<array{arguments: array<string, mixed>, result: array<string, mixed>}>  $sharedPrograms
     * @return list<AgentTool>
     */
    private function tools(Assistant $assistant, Conversation $conversation, array $sharedPrograms): array
    {
        $dataTools = in_array(RunProgramTool::NAME, $assistant->toolNames(), true)
            ? [$this->programTools->onlyWayToData($assistant, $conversation, $sharedPrograms)]
            : [new BasicCalculatorTool, ...$this->mcpTools->readOnlyFor($assistant)];

        return [
            new GetCurrentDatetimeTool,
            ...$dataTools,
            ...$this->skillTools->forAssistant($assistant),
            ...$this->archiveTools->forAssistant($assistant),
            new DeliverFindingsTool,
        ];
    }
}
