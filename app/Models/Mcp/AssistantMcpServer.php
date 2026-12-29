<?php

namespace App\Models\Mcp;

use App\Models\Assistants\Assistant;
use App\Models\Assistants\Tool;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * An assistant connected to an MCP server. On a server that manages its
 * assistants, it keeps the id and token the server gave the assistant.
 */
#[Fillable(['assistant_id', 'mcp_server_id', 'remote_id', 'token'])]
class AssistantMcpServer extends Model
{
    protected $table = 'assistant_mcp_server';

    protected $hidden = ['token'];

    public function assistant(): BelongsTo
    {
        return $this->belongsTo(Assistant::class);
    }

    public function mcpServer(): BelongsTo
    {
        return $this->belongsTo(McpServer::class);
    }

    /**
     * The server's tools the user lets the assistant use.
     */
    public function tools(): HasMany
    {
        return $this->hasMany(Tool::class)->withAttributes(['assistant_id' => $this->assistant_id]);
    }

    /**
     * The server's skills the user lets the assistant use.
     */
    public function skills(): HasMany
    {
        return $this->hasMany(Skill::class);
    }

    /**
     * What the assistant identifies itself with: its own token, or the
     * server's when the server doesn't manage its assistants.
     */
    public function accessToken(): ?string
    {
        return $this->token ?? $this->mcpServer->token;
    }

    protected function casts(): array
    {
        return ['token' => 'encrypted'];
    }
}
