<?php

namespace App\Models\Mcp;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * A skill of an MCP server the user lets a connected assistant use.
 */
#[Fillable(['name'])]
class Skill extends Model
{
    public function assistantMcpServer(): BelongsTo
    {
        return $this->belongsTo(AssistantMcpServer::class);
    }
}
