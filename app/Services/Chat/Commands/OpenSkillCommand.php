<?php

namespace App\Services\Chat\Commands;

use App\Contracts\ChatCommand;
use App\DTOs\ChatTurnReply;
use App\DTOs\IncomingChatMessage;
use App\DTOs\ToolCallRequest;
use App\Services\AgentLoop\Tools\OpenSkillTool;
use App\Services\Chat\ChatTurnRunner;
use App\Services\Mcp\McpSkill;

/**
 * Answers a message with one skill, which the app opens before the assistant starts.
 */
class OpenSkillCommand implements ChatCommand
{
    public function __construct(
        private readonly ChatTurnRunner $chatTurnRunner,
        private readonly McpSkill $skill,
    ) {}

    public function name(): string
    {
        return "/{$this->skill->listedName()}";
    }

    public function handle(IncomingChatMessage $message, string $argument): ChatTurnReply
    {
        $openSkill = ToolCallRequest::fromApp(OpenSkillTool::NAME, ['skill' => $this->skill->name()]);

        return $this->chatTurnRunner->run($message->withOpeningCall($openSkill));
    }
}
