<?php

namespace App\Services\Mcp;

use Illuminate\Support\Collection;
use Laravel\Mcp\WebClient;

/**
 * An MCP client that also lists the skills of a server.
 */
class McpClient extends WebClient
{
    /**
     * @return Collection<int, array<string, mixed>>
     */
    public function skills(): Collection
    {
        return (new ListSkills)->handle($this->protocol);
    }
}
