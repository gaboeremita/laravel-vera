<?php

namespace App\Providers;

use App\Actions\World\Activities\Effects\GiveCredits;
use App\Actions\World\Activities\Effects\GiveItems;
use App\Actions\World\Activities\Effects\MakePassable;
use App\Actions\World\Activities\Effects\RevealFact;
use App\Actions\World\Activities\Effects\ShowText;
use App\Actions\World\Activities\Effects\TakeCredits;
use App\Actions\World\Activities\Effects\TakeItems;
use App\Contracts\EmbeddingProvider;
use App\Contracts\SttProvider;
use App\Models\Archives\Archive;
use App\Models\Archives\ArchiveEntry;
use App\Models\Assistants\Assistant;
use App\Models\Assistants\AssistantUser;
use App\Models\Assistants\Emotion;
use App\Models\Conversations\Message;
use App\Models\User;
use App\Models\World\Inventory\Item;
use App\Models\World\Regions\Region;
use App\Models\World\Sessions\WorldSession;
use App\Models\World\World;
use App\Providers\Embeddings\OllamaEmbeddingProvider;
use App\Providers\Stt\WhisperSttProvider;
use Illuminate\Database\Eloquent\Relations\Relation;
use Illuminate\Routing\Route as RoutingRoute;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {

        $this->app->bind(EmbeddingProvider::class, function () {
            return new OllamaEmbeddingProvider(
                baseUrl: config('ai.embedding.url'),
                model: config('ai.embedding.model'),
            );
        });

        $this->app->bind(SttProvider::class, function () {
            return new WhisperSttProvider(
                baseUrl: config('ai.stt.url'),
                model: config('ai.stt.model'),
                timeout: config('ai.stt.timeout'),
            );
        });

        $this->app->tag([
            GiveItems::class,
            TakeItems::class,
            GiveCredits::class,
            TakeCredits::class,
            ShowText::class,
            RevealFact::class,
            MakePassable::class,
        ], 'activityEffects');
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        Relation::enforceMorphMap([
            'archive_entry' => ArchiveEntry::class,
            'assistant' => Assistant::class,
            'emotion' => Emotion::class,
            'item' => Item::class,
            'message' => Message::class,
            'region' => Region::class,
            'user' => User::class,
            'world' => World::class,
        ]);

        $this->bindRouteRecords();
    }

    /**
     * Loads the records the signed-in user owns: their pair with an
     * assistant, their archives and their session in a world.
     */
    private function bindRouteRecords(): void
    {
        Route::bind('assistant', fn (string $assistantId): AssistantUser => AssistantUser::where('user_id', Auth::id())
            ->where('assistant_id', $assistantId)
            ->firstOrFail());

        Route::bind('archive', fn (string $archiveId): Archive => Archive::where('user_id', Auth::id())->findOrFail($archiveId));

        Route::bind('session', fn (string $sessionId, RoutingRoute $route): WorldSession => WorldSession::whereHas('worldUser', fn ($query) => $query->where('user_id', Auth::id())->where('world_id', $route->parameter('world')))
            ->findOrFail($sessionId));
    }
}
