<?php

namespace App\Models;

// use Illuminate\Contracts\Auth\MustVerifyEmail;
use App\Models\Ai\AiProvider;
use App\Models\Ai\ImageGenProvider;
use App\Models\Ai\VideoGenProvider;
use App\Models\Ai\VoiceProvider;
use App\Models\Archives\Archive;
use App\Models\Archives\Tag;
use App\Models\Assistants\Assistant;
use App\Models\Assistants\AssistantUser;
use App\Models\Conversations\Conversation;
use App\Models\Mcp\McpServer;
use App\Models\World\World;
use App\Models\World\WorldUser;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\MorphMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

#[Fillable(['name', 'email', 'password'])]
#[Hidden(['password', 'remember_token'])]
class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasApiTokens, HasFactory, Notifiable;

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
        ];
    }

    public function settings(): HasMany
    {
        return $this->hasMany(Settings::class);
    }

    public function conversations(): MorphMany
    {
        return $this->morphMany(Conversation::class, 'owner');
    }

    public function archives(): HasMany
    {
        return $this->hasMany(Archive::class);
    }

    public function tags(): HasMany
    {
        return $this->hasMany(Tag::class);
    }

    public function aiProviders(): HasMany
    {
        return $this->hasMany(AiProvider::class);
    }

    public function imageGenProviders(): HasMany
    {
        return $this->hasMany(ImageGenProvider::class);
    }

    public function videoGenProviders(): HasMany
    {
        return $this->hasMany(VideoGenProvider::class);
    }

    public function voiceProviders(): HasMany
    {
        return $this->hasMany(VoiceProvider::class);
    }

    public function mcpServers(): HasMany
    {
        return $this->hasMany(McpServer::class);
    }

    public function assistants(): BelongsToMany
    {
        return $this->belongsToMany(Assistant::class)
            ->using(AssistantUser::class)
            ->withTimestamps();
    }

    public function worlds(): BelongsToMany
    {
        return $this->belongsToMany(World::class, 'world_user')
            ->using(WorldUser::class)
            ->withTimestamps();
    }
}
