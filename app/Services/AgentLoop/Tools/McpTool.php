<?php

namespace App\Services\AgentLoop\Tools;

use App\Contracts\GivenByProvider;
use App\Helpers\ShortId;
use App\Models\Mcp\McpServer;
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
    ) {}

    public function name(): string
    {
        return $this->server->namePrefix().'__'.$this->tool->name;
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
     * named in the result, so the chat can ask the user about it. Structured
     * data is the result when there is some, and servers usually repeat it as
     * text, so a text is only kept when it says something else. The id is for
     * charts, programs and citations to name the result.
     */
    public function handle(array $arguments): array
    {
        $result = $this->client->callTool($this->tool->name, $arguments);

        $text = $result->text();
        $data = $result->structuredContent === null ? null : json_encode($result->structuredContent, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);

        if ($result->isError) {
            return ['error' => $text !== '' ? $text : $data ?? 'The server gave no reason.'];
        }

        $actionId = $this->server->declared()->offersAdministration() ? $result->meta[self::ACTION_ID] ?? null : null;

        return [
            'resultId' => ShortId::make(),
            'result' => $data ?? $text,
            ...($data === null || $text === '' || json_validate($text) ? [] : ['text' => $text]),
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
