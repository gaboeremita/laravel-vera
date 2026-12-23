<?php

namespace App\Services\AgentLoop\Tools;

use App\Contracts\GivenByProvider;
use App\DTOs\DataTable;
use App\Models\Mcp\McpServer;
use Illuminate\Support\Str;
use Laravel\Mcp\Client;
use Laravel\Mcp\Client\Primitives\Tool;

/**
 * One tool of an MCP server, called with the assistant's token. Its name is
 * prefixed with the server's, so tools of different servers can't clash.
 */
class McpTool implements GivenByProvider
{
    /**
     * Where a server's result names an action that waits for the user's approval.
     */
    private const string ACTION_ID = 'approval/actionId';

    public function __construct(
        private readonly Client $client,
        private readonly McpServer $server,
        private readonly Tool $tool,
        private readonly bool $identifiesTables = true,
    ) {}

    /**
     * The same tool for programs, which load tables of any size and have no use
     * for their ids. Finding out whether a text is a table takes several times its size in memory.
     */
    public function forPrograms(): self
    {
        return new self($this->client, $this->server, $this->tool, identifiesTables: false);
    }

    public function name(): string
    {
        return Str::slug($this->server->name, '_').'__'.$this->tool->name;
    }

    public function description(): string
    {
        return "{$this->server->name}: ".($this->tool->description ?? $this->tool->title ?? $this->tool->name);
    }

    /**
     * Whether the server says the tool changes nothing.
     */
    public function isReadOnly(): bool
    {
        return ($this->tool->annotations['readOnlyHint'] ?? false) === true;
    }

    /**
     * The schema as the server wrote it. A tool without arguments has an empty
     * JSON object for its properties, which PHP reads as an empty list.
     */
    public function parameters(): array
    {
        $schema = $this->tool->inputSchema;

        return [...$schema, 'properties' => ($schema['properties'] ?? []) === [] ? new \stdClass : $schema['properties']];
    }

    /**
     * A tool error the server reports, such as a refused query, goes back to the
     * model as the result, so it can explain or correct it rather than retry. An
     * action that waits for approval on a server that manages its assistants is
     * named in the result, so the chat can ask the user about it. A table gets an
     * id, so a chart can be drawn from it.
     */
    public function handle(array $arguments): array
    {
        $result = $this->client->callTool($this->tool->name, $arguments);

        if ($result->isError) {
            return ['error' => $result->text()];
        }

        $actionId = $this->server->declared()->offersAdministration() ? $result->meta[self::ACTION_ID] ?? null : null;

        return [
            ...($this->identifiesTables ? DataTable::idOf($result->text()) : []),
            'result' => $result->text(),
            ...($actionId === null ? [] : ['mcpAction' => ['id' => (string) $actionId, 'mcpServerId' => $this->server->id]]),
        ];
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
