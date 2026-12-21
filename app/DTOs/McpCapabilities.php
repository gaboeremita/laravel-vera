<?php

namespace App\DTOs;

use App\Exceptions\McpServerFailed;
use Laravel\Mcp\Enums\Extension;

/**
 * What an MCP server declared it offers when VERA connected to it.
 */
class McpCapabilities
{
    /**
     * The extension of a server that creates its assistants, gives them roles
     * and waits for the user's approval of their changes, through an admin API.
     */
    public const string ADMINISTRATION = 'vera/assistant-administration';

    /**
     * @param  array<string, mixed>  $declared  the server's capabilities, as it sent them
     */
    public function __construct(public readonly array $declared) {}

    public function offersTools(): bool
    {
        return isset($this->declared['tools']);
    }

    public function offersSkills(): bool
    {
        return isset($this->declared['extensions'][Extension::Skills->value]);
    }

    public function offersAdministration(): bool
    {
        return isset($this->declared['extensions'][self::ADMINISTRATION]);
    }

    /**
     * The address of the server's admin API. Only a path is taken from the
     * declaration, so VERA's client token never goes to another site.
     *
     * @throws McpServerFailed when the server offers no administration, or declares it badly
     */
    public function administrationUrl(string $serverName, string $serverUrl): string
    {
        $path = $this->declared['extensions'][self::ADMINISTRATION]['path'] ?? null;

        if (! $this->offersAdministration()) {
            throw new McpServerFailed("{$serverName} doesn't manage its assistants, so it has no roles or approvals.");
        }

        if (! is_string($path) || ! str_starts_with($path, '/') || str_starts_with($path, '//')) {
            throw new McpServerFailed("{$serverName} declares its admin API at a path that isn't on the same server.");
        }

        $parts = parse_url($serverUrl);
        $port = isset($parts['port']) ? ":{$parts['port']}" : '';

        return "{$parts['scheme']}://{$parts['host']}{$port}".rtrim($path, '/');
    }

    /**
     * What the server offers, by name, for the forms.
     *
     * @return list<string>
     */
    public function offers(): array
    {
        return array_keys(array_filter([
            'tools' => $this->offersTools(),
            'skills' => $this->offersSkills(),
            'administration' => $this->offersAdministration(),
        ]));
    }
}
