<?php

namespace App\Services\Chat\Commands;

use App\DTOs\IncomingChatMessage;
use App\Enums\AssistantMode;
use App\Services\Chat\ChatTurnRunner;
use App\Services\Chat\Tools\SkillTools;
use App\Services\Mcp\McpSkill;
use App\Services\Mcp\McpSkills;

/**
 * The slash commands an assistant has for its skills, one for each, where the channel lets it use them.
 */
class SkillCommands
{
    public function __construct(
        private readonly McpSkills $mcpSkills,
        private readonly ChatTurnRunner $chatTurnRunner,
    ) {}

    /**
     * @return list<OpenSkillCommand>
     */
    public function for(IncomingChatMessage $message): array
    {
        $assistant = $message->assistantUser->assistant;
        $usesSkills = $assistant->mode === AssistantMode::Agent
            && $message->world === null
            && in_array(SkillTools::class, $message->channel->toolProviders(), true);

        return $usesSkills
            ? array_map(fn (McpSkill $skill): OpenSkillCommand => new OpenSkillCommand($this->chatTurnRunner, $skill), $this->mcpSkills->forAssistant($assistant))
            : [];
    }
}
