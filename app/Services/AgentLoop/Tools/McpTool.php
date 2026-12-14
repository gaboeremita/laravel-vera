<?php

namespace App\Services\AgentLoop\Tools;

use App\Contracts\AgentTool;
use Illuminate\Support\Str;
use Laravel\Mcp\Client;
use Laravel\Mcp\Client\Primitives\Tool;

/**
 * One tool of an MCP server, called with the assistant's token. Its name is
 * prefixed with the server's, so tools of different servers can't clash.
 */
class McpTool implements AgentTool
{
    public function __construct(
        private readonly Client $client,
        private readonly string $serverName,
        private readonly Tool $tool,
    ) {}

    public function name(): string
    {
        return Str::slug($this->serverName, '_').'__'.$this->tool->name;
    }

    public function description(): string
    {
        return "{$this->serverName}: ".($this->tool->description ?? $this->tool->title ?? $this->tool->name);
    }

    public function parameters(): array
    {
        return $this->tool->inputSchema;
    }

    /**
     * A tool error the server reports, such as a refused query, goes back to the
     * model as the result, so it can explain or correct it rather than retry.
     */
    public function handle(array $arguments): array
    {
        $result = $this->client->callTool($this->tool->name, $arguments);

        return $result->isError ? ['error' => $result->text()] : ['result' => $result->text()];
    }

    public function timeoutSeconds(): int
    {
        return config('agent.mcp_tool_timeout');
    }

    /**
     * One attempt: a tool that changes something must not run twice.
     */
    public function retryAttempts(): int
    {
        return 1;
    }
}
