<?php

namespace App\Models\Mcp;

use App\Models\Assistants\Assistant;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * An assistant connected to an MCP server, with the id and token the server
 * gave it.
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

    protected function casts(): array
    {
        return ['token' => 'encrypted'];
    }
}
