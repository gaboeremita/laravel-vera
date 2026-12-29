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
use Illuminate\Support\Str;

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

    /**
     * What the names of its tools and skills start with, so those of different
     * servers stay apart.
     */
    public function namePrefix(): string
    {
        return self::namePrefixOf($this->name);
    }

    public static function namePrefixOf(string $name): string
    {
        return Str::slug($name, '_');
    }

    /**
     * Whether the URL leads to the same scheme, host and port as the server's.
     * What was given to one of them is not for another.
     */
    public function sharesOriginWith(string $url): bool
    {
        return self::originOf($this->url) === self::originOf($url);
    }

    /**
     * @return array{0: ?string, 1: ?string, 2: ?int}
     */
    private static function originOf(string $url): array
    {
        $parts = parse_url($url);
        $scheme = strtolower($parts['scheme'] ?? '');

        return [$scheme, strtolower($parts['host'] ?? ''), $parts['port'] ?? ['http' => 80, 'https' => 443][$scheme] ?? null];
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
