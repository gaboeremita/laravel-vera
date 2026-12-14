<?php

namespace App\Models\Mcp;

use App\Models\User;
use Database\Factories\Mcp\McpServerFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['user_id', 'name', 'url', 'token'])]
class McpServer extends Model
{
    /** @use HasFactory<McpServerFactory> */
    use HasFactory;

    protected $hidden = ['token'];

    protected $appends = ['has_token'];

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

    protected function casts(): array
    {
        return ['token' => 'encrypted'];
    }
}
