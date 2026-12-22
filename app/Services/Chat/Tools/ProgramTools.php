<?php

namespace App\Services\Chat\Tools;

use App\Contracts\ToolProvider;
use App\DTOs\ChatTurnContext;
use App\Enums\AssistantMode;
use App\Models\Assistants\Assistant;
use App\Models\Conversations\Conversation;
use App\Prompts\Programs\RunDataProgramToolPrompt;
use App\Prompts\Programs\RunProgramToolPrompt;
use App\Services\AgentLoop\ToolExecutor;
use App\Services\AgentLoop\Tools\McpTool;
use App\Services\AgentLoop\Tools\RequestReviewTool;
use App\Services\AgentLoop\Tools\RunProgramTool;
use App\Services\AgentLoop\Tools\StartSubagentsTool;
use App\Services\Mcp\McpSkills;
use App\Services\Programs\ProgramRunner;
use App\Services\Programs\PythonContainer;

/**
 * Lets an agent calculate with programs, which reach only those of their MCP tools that read.
 */
class ProgramTools implements ToolProvider
{
    public function __construct(
        private readonly ToolExecutor $toolExecutor,
        private readonly McpTools $mcpTools,
        private readonly McpSkills $mcpSkills,
    ) {}

    public function tools(ChatTurnContext $turn): array
    {
        if ($turn->assistant->mode !== AssistantMode::Agent || ! $turn->supportsTools() || $turn->world() !== null) {
            return [];
        }

        $tools = $this->mcpTools->readOnlyFor($turn->assistant);

        $continuation = $turn->message->continuation;

        return [$this->programTool(
            $turn->assistant,
            $turn->conversation(),
            $tools,
            new RunProgramToolPrompt($tools),
            $continuation === null ? [] : $turn->conversation()->programsSharedSince($continuation->question),
            canShare: array_intersect([StartSubagentsTool::NAME, RequestReviewTool::NAME], $turn->assistant->toolNames()) !== [],
        )];
    }

    /**
     * For an agent that reaches its data only through programs, so just what they return is read by its model.
     *
     * @param  list<array{arguments: array{code: string, skill?: string}}>  $sharedPrograms
     */
    public function onlyWayToData(Assistant $assistant, Conversation $conversation, array $sharedPrograms): RunProgramTool
    {
        $tools = $this->mcpTools->readOnlyFor($assistant);

        return $this->programTool($assistant, $conversation, $tools, new RunDataProgramToolPrompt($tools), $sharedPrograms);
    }

    /**
     * Each tool has a container of its own, since programs keep what they define.
     *
     * @param  list<McpTool>  $tools
     * @param  list<array{arguments: array{code: string, skill?: string}}>  $sharedPrograms
     */
    private function programTool(Assistant $assistant, Conversation $conversation, array $tools, RunProgramToolPrompt $prompt, array $sharedPrograms, bool $canShare = false): RunProgramTool
    {
        return new RunProgramTool(new ProgramRunner(new PythonContainer, $this->toolExecutor), $conversation, array_map(fn (McpTool $tool): McpTool => $tool->forPrograms(), $tools), $this->mcpSkills->forAssistant($assistant), $prompt, $sharedPrograms, $canShare);
    }
}
