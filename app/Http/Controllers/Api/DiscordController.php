<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Assistants\AssistantUser;
use App\Models\Discord\DiscordChannel;
use App\Models\Discord\DiscordServer;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Http;

class DiscordController extends Controller
{
    public function discovery(Request $request, AssistantUser $assistantUser): JsonResponse
    {
        $apiConfig = config('ai.discord');

        try {
            $response = Http::timeout($apiConfig['timeout'])
                ->withHeaders(['X-Internal-Secret' => $apiConfig['api_secret']])
                ->get("{$apiConfig['api_url']}/assistants/{$assistantUser->assistant_id}/discovery");
        } catch (\Throwable $e) {
            return response()->json(['guilds' => [], 'message' => 'discord-api is unreachable'], 502);
        }

        if ($response->notFound()) {
            return response()->json(['guilds' => [], 'message' => 'No Discord bot configured for this assistant']);
        }

        if ($response->failed()) {
            return response()->json(['guilds' => [], 'message' => 'discord-api request failed'], 502);
        }

        $guilds = $response->json('guilds', []);
        $servers = $this->syncGuilds($guilds);

        $serverPrompts = $assistantUser->discordServers()
            ->whereIn('discord_server_id', $servers->pluck('id'))
            ->get()
            ->keyBy('discord_server_id');

        $channelConfigs = $assistantUser->discordChannels()
            ->whereIn('discord_channel_id', $servers->flatMap->channels->pluck('id'))
            ->get()
            ->keyBy('discord_channel_id');

        foreach ($guilds as &$guild) {
            $server = $servers->firstWhere('discord_guild_id', $guild['id']);
            $guild['prompt'] = $serverPrompts->get($server->id)?->prompt ?? [];

            foreach ($guild['channels'] as &$channel) {
                $dbChannel = $server->channels->firstWhere('discord_channel_id', $channel['id']);
                $channelConfig = $channelConfigs->get($dbChannel->id);
                $channel['trigger_mode'] = $channelConfig?->trigger_mode ?? 'off';
                $channel['prompt'] = $channelConfig?->prompt ?? [];
            }
        }

        return response()->json(['guilds' => $guilds, 'dms' => $this->dms($assistantUser)]);
    }

    /**
     * DM channels aren't discoverable through discord-api ahead of time — a bot only learns
     * about one once a message arrives (see DiscordMessageController), so
     * this reads what's already been recorded locally instead of calling out to discord-api.
     *
     * @return array<int, array{id: string, name: string, prompt: array}>
     */
    private function dms(AssistantUser $assistantUser): array
    {
        $dmChannels = DiscordChannel::whereNull('discord_server_id')->get();

        $channelConfigs = $assistantUser->discordChannels()
            ->whereIn('discord_channel_id', $dmChannels->pluck('id'))
            ->get()
            ->keyBy('discord_channel_id');

        return $dmChannels->map(fn (DiscordChannel $channel) => [
            'id' => $channel->discord_channel_id,
            'name' => $channel->name,
            'prompt' => $channelConfigs->get($channel->id)?->prompt ?? [],
        ])->values()->all();
    }

    public function updateServerPrompt(Request $request, AssistantUser $assistantUser, string $guildId): JsonResponse
    {
        $validated = $request->validate(['prompt' => ['present', 'array']]);

        $server = DiscordServer::where('discord_guild_id', $guildId)->firstOrFail();

        $pivot = $assistantUser->discordServers()->updateOrCreate(['discord_server_id' => $server->id], ['prompt' => $validated['prompt']]);

        return response()->json(['prompt' => $pivot->prompt]);
    }

    /**
     * Keep the internal discord_servers/discord_channels records in sync with what
     * discord-api actually sees live, so per-assistant config can reference a stable
     * internal id instead of raw Discord identifiers.
     *
     * @param  array<int, array{id: string, name: string, channels: array<int, array{id: string, name: string}>}>  $guilds
     * @return Collection<int, DiscordServer>
     */
    private function syncGuilds(array $guilds): Collection
    {
        return collect($guilds)->map(function (array $guild) {
            $server = DiscordServer::updateOrCreate(
                ['discord_guild_id' => $guild['id']],
                ['name' => $guild['name']],
            );

            $server->setRelation('channels', collect($guild['channels'])->map(
                fn (array $channel) => DiscordChannel::updateOrCreate(
                    ['discord_channel_id' => $channel['id']],
                    ['discord_server_id' => $server->id, 'name' => $channel['name']],
                )
            ));

            return $server;
        });
    }
}
