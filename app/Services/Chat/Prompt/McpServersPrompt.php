<?php

namespace App\Services\Chat\Prompt;

use App\Contracts\PromptContributor;
use App\Directors\PromptDirector;
use App\DTOs\ChatTurnContext;
use App\Enums\AssistantMode;
use App\Enums\TurnSection;
use App\Models\Assistants\Assistant;
use App\Services\Mcp\McpConnections;

/**
 * Adds what each of an agent's MCP servers says about itself and its tools,
 * and names the servers that could not be reached this turn.
 */
class McpServersPrompt implements PromptContributor
{
    public function __construct(private readonly McpConnections $connections) {}

    public function contribute(ChatTurnContext $turn, PromptDirector $director): void
    {
        if ($turn->assistant->mode !== AssistantMode::Agent || ! $turn->supportsTools()) {
            return;
        }

        $this->describe($turn->assistant, $director);
    }

    public function describe(Assistant $assistant, PromptDirector $director): void
    {
        foreach ($this->connections->forAssistant($assistant) as ['server' => $server, 'client' => $client]) {
            if (($server->tools()->exists() || $server->skills()->exists()) && filled($instructions = $client->instructions())) {
                $director->addOccasional('mcp servers', [$server->mcpServer->name => $instructions]);
            }
        }

        foreach ($this->connections->unreachableFor($assistant) as $server) {
            $director->addToTurn(TurnSection::CurrentState, 'unreachable mcp servers', [
                "{$server->mcpServer->name} could not be reached, so its tools, skills and data are unavailable right now. When a request needs them, tell the user so plainly, and answer the rest with the tools you have.",
            ]);
        }
    }
}
