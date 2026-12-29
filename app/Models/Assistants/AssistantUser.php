<?php

namespace App\Models\Assistants;

use App\Enums\LiveText;
use App\Models\Conversations\Conversation;
use App\Models\Discord\AssistantDiscordChannel;
use App\Models\Discord\AssistantDiscordServer;
use App\Models\Mcp\AssistantMcpServer;
use App\Models\Settings;
use App\Models\User;
use Database\Factories\Assistants\AssistantUserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\Relations\Pivot;

#[Fillable(['memory_prompt'])]
class AssistantUser extends Pivot
{
    /** @use HasFactory<AssistantUserFactory> */
    use HasFactory;

    public $incrementing = true;

    protected function casts(): array
    {
        return [
            'memory_prompt' => 'array',
        ];
    }

    public function assistant(): BelongsTo
    {
        return $this->belongsTo(Assistant::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function emotions(): HasMany
    {
        return $this->hasMany(Emotion::class, 'assistant_id', 'assistant_id');
    }

    public function poses(): HasMany
    {
        return $this->hasMany(Pose::class, 'assistant_id', 'assistant_id');
    }

    /**
     * The user's chats with this assistant: the user owns them and the
     * assistant is the counterpart.
     */
    public function conversations(): HasMany
    {
        return $this->hasMany(Conversation::class, 'owner_id', 'user_id')->withAttributes([
            'owner_type' => (new User)->getMorphClass(),
            'counterpart_type' => (new Assistant)->getMorphClass(),
            'counterpart_id' => $this->assistant_id,
        ]);
    }

    public function settings(): HasOne
    {
        return $this->hasOne(Settings::class, 'user_id', 'user_id')->withAttributes(['assistant_id' => $this->assistant_id]);
    }

    /**
     * Read from the database on every call: the Telegram poller keeps one
     * instance for as long as it runs, while the user changes settings in the app.
     */
    public function setting(string $key, mixed $default = null): mixed
    {
        return $this->settings()->first()?->data[$key] ?? $default;
    }

    /**
     * What the user chose to see while the assistant writes it.
     *
     * @return list<LiveText>
     */
    public function liveTexts(): array
    {
        ['thinking' => $thinking, 'replies' => $replies] = ($this->settings()->first() ?? new Settings)->streaming();

        return [...($thinking ? [LiveText::Thinking] : []), ...($replies ? [LiveText::Reply] : [])];
    }

    /**
     * Saves the given settings and leaves the others as they are.
     *
     * @param  array<string, mixed>  $values
     */
    public function saveSettings(array $values): Settings
    {
        $settings = $this->settings()->firstOrNew();
        $settings->data = [...$settings->data ?? [], ...$values];
        $settings->save();

        return $settings;
    }

    /**
     * The assistant's connection to one of the user's MCP servers.
     */
    public function mcpServerConnection(int $mcpServerId): AssistantMcpServer
    {
        return $this->user->mcpServers()->findOrFail($mcpServerId)
            ->assistantMcpServers()->where('assistant_id', $this->assistant_id)->firstOrFail();
    }

    public function discordServers(): HasMany
    {
        return $this->hasMany(AssistantDiscordServer::class, 'assistant_user_id');
    }

    public function discordChannels(): HasMany
    {
        return $this->hasMany(AssistantDiscordChannel::class, 'assistant_user_id');
    }
}
