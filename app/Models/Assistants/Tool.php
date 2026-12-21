<?php

namespace App\Models\Assistants;

use App\Models\Mcp\AssistantMcpServer;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * A tool the user lets an assistant use: one of VERA's own, or one of an MCP
 * server the assistant is connected to.
 */
#[Fillable(['name'])]
class Tool extends Model
{
    public function assistant(): BelongsTo
    {
        return $this->belongsTo(Assistant::class);
    }

    public function assistantMcpServer(): BelongsTo
    {
        return $this->belongsTo(AssistantMcpServer::class);
    }
}
