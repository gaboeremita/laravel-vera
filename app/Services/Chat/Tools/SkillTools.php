<?php

namespace App\Services\Chat\Tools;

use App\Actions\Reports\FindReportCorrections;
use App\Contracts\ToolProvider;
use App\DTOs\ChatTurnContext;
use App\Enums\AssistantMode;
use App\Models\Assistants\Assistant;
use App\Models\Conversations\Conversation;
use App\Models\Conversations\Message;
use App\Services\AgentLoop\Tools\DeliverReportTool;
use App\Services\AgentLoop\Tools\OpenSkillTool;
use App\Services\Mcp\McpSkills;

/**
 * Lets an agent open the skills the user picked from its MCP servers, and hand
 * in the reports they lead to.
 */
class SkillTools implements ToolProvider
{
    public function __construct(
        private readonly McpSkills $mcpSkills,
        private readonly FindReportCorrections $findReportCorrections,
    ) {}

    public function tools(ChatTurnContext $turn): array
    {
        if ($turn->assistant->mode !== AssistantMode::Agent || ! $turn->supportsTools() || $turn->world() !== null) {
            return [];
        }

        $skillTools = $this->forAssistant($turn->assistant, $this->openedIn($turn->conversation()));

        return $skillTools === [] ? [] : [...$skillTools, new DeliverReportTool($this->findReportCorrections, $turn->conversation())];
    }

    /**
     * @param  list<string>  $opened  the names of the skills already open
     * @return list<OpenSkillTool>
     */
    public function forAssistant(Assistant $assistant, array $opened = []): array
    {
        $skills = $this->mcpSkills->forAssistant($assistant);

        return $skills === [] ? [] : [new OpenSkillTool($skills, $opened)];
    }

    /**
     * @return list<string>
     */
    private function openedIn(Conversation $conversation): array
    {
        return $conversation->messages()
            ->where('role', 'tool_call')
            ->whereJsonContains('tool_calls', [['name' => OpenSkillTool::NAME]])
            ->get(['id', 'tool_calls'])
            ->flatMap(fn (Message $message): array => $message->tool_calls)
            ->pluck('arguments.skill')
            ->filter()
            ->unique()
            ->values()
            ->all();
    }
}
