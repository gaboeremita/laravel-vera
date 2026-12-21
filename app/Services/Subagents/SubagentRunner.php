<?php

namespace App\Services\Subagents;

use App\Actions\Archives\RetrieveArchiveEntries;
use App\Actions\Conversations\ComposeChatRequest;
use App\Contracts\AgentTool;
use App\Directors\PromptDirector;
use App\Enums\SubagentStatus;
use App\Enums\TurnSection;
use App\Exceptions\SubagentStopped;
use App\Models\Assistants\Assistant;
use App\Models\Conversations\Conversation;
use App\Models\Conversations\Subagent;
use App\Services\AgentLoop\Tools\BasicCalculatorTool;
use App\Services\AgentLoop\Tools\GetCurrentDatetimeTool;
use App\Services\AgentLoop\Tools\RunProgramTool;
use App\Services\Chat\ChatModelRunner;
use App\Services\Chat\Prompt\McpServersPrompt;
use App\Services\Chat\Tools\McpTools;
use App\Services\Programs\ProgramRunner;
use RuntimeException;

/**
 * Has a subagent do its task: with its own instructions and context, and only
 * those of the assistant's tools that read.
 */
class SubagentRunner
{
    public function __construct(
        private readonly RetrieveArchiveEntries $retrieveArchiveEntries,
        private readonly McpServersPrompt $mcpServersPrompt,
        private readonly McpTools $mcpTools,
        private readonly ProgramRunner $programRunner,
        private readonly ComposeChatRequest $composeChatRequest,
        private readonly ChatModelRunner $modelRunner,
    ) {}

    public function run(Subagent $subagent): void
    {
        if (! $subagent->moveTo(SubagentStatus::Working)) {
            return;
        }

        $conversation = $subagent->message->conversation;
        $assistant = $conversation->assistantUser()->assistant;
        $aiModel = $subagent->aiModel ?? throw new RuntimeException('The model it was going to use no longer exists.');

        $director = (new PromptDirector(['instructions' => $subagent->kind->instructions()->text()]))
            ->withModelPrompts($aiModel)
            ->withRetrieval($this->retrieveArchiveEntries->handle($assistant, $subagent->task))
            ->addToTurn(TurnSection::CurrentState, 'today', now()->format('l, j F Y'));
        $this->mcpServersPrompt->describe($assistant, $director);

        try {
            $result = $this->modelRunner->run(
                $assistant,
                $aiModel,
                $this->composeChatRequest->handle($director->build(), [], ['role' => 'user', 'content' => $subagent->task]),
                $subagent,
                $this->tools($assistant, $conversation),
            );
        } catch (SubagentStopped) {
            return;
        }

        $subagent->moveTo(
            $result->hasGivenUp ? SubagentStatus::Failed : SubagentStatus::Done,
            [$result->hasGivenUp ? 'error' : 'findings' => $result->content, 'usage' => $result->usage],
        );
    }

    /**
     * @return list<AgentTool>
     */
    private function tools(Assistant $assistant, Conversation $conversation): array
    {
        $mcpTools = $this->mcpTools->readOnlyFor($assistant);

        return [new GetCurrentDatetimeTool, new BasicCalculatorTool, new RunProgramTool($this->programRunner, $conversation, $mcpTools), ...$mcpTools];
    }
}
