<?php

namespace App\Models\Mcp;

use App\DTOs\McpCapabilities;
use App\Models\User;
use Database\Factories\Mcp\McpServerFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * An MCP server of the user's, with the address of its MCP endpoint, VERA's
 * token for it and what it declared it offers when it was saved.
 */
#[Fillable(['user_id', 'name', 'url', 'token', 'capabilities'])]
class McpServer extends Model
{
    /** @use HasFactory<McpServerFactory> */
    use HasFactory;

    protected $hidden = ['token', 'capabilities'];

    protected $appends = ['has_token', 'offers'];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function assistantMcpServers(): HasMany
    {
        return $this->hasMany(AssistantMcpServer::class);
    }

    protected function hasToken(): Attribute
    {
        return Attribute::get(fn () => ! empty($this->token));
    }

    /**
     * What the server offered when it was saved.
     */
    public function declared(): McpCapabilities
    {
        return new McpCapabilities($this->capabilities ?? []);
    }

    /**
     * @return Attribute<list<string>, never>
     */
    protected function offers(): Attribute
    {
        return Attribute::get(fn (): array => $this->declared()->offers());
    }

    protected function casts(): array
    {
        return ['token' => 'encrypted', 'capabilities' => 'array'];
    }
}
