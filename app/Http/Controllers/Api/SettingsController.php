<?php

namespace App\Http\Controllers\Api;

use App\Enums\Theme;
use App\Http\Controllers\Controller;
use App\Http\Requests\UpdateSettingsRequest;
use App\Models\Assistants\AssistantUser;
use App\Models\Discord\AssistantDiscordChannel;
use Illuminate\Http\JsonResponse;

class SettingsController extends Controller
{
    public function show(AssistantUser $assistantUser): JsonResponse
    {
        $settings = $assistantUser->settings?->data ?? [];

        $discordChannels = $assistantUser->discordChannels()
            ->with('channel.server')
            ->get()
            ->filter(fn (AssistantDiscordChannel $ac) => $ac->channel->server !== null)
            ->map(fn (AssistantDiscordChannel $ac) => [
                'guild_id' => $ac->channel->server->discord_guild_id,
                'guild_name' => $ac->channel->server->name,
                'channel_id' => $ac->channel->discord_channel_id,
                'channel_name' => $ac->channel->name,
                'trigger_mode' => $ac->trigger_mode,
            ])
            ->values();

        return response()->json([
            'selected_theme' => $settings['theme'] ?? 'default',
            'available_themes' => array_column(Theme::cases(), 'value'),
            'ai_model_id' => $settings['ai_model_id'] ?? null,
            'image_gen_model_id' => $settings['image_gen_model_id'] ?? null,
            'video_gen_model_id' => $settings['video_gen_model_id'] ?? null,
            'tts_model_id' => $settings['tts_model_id'] ?? null,
            'tts_voice' => $settings['tts_voice'] ?? null,
            'discordVoiceResponseMode' => $settings['discordVoiceResponseMode'] ?? 'both',
            'discord_channels' => $discordChannels,
        ]);
    }

    public function update(UpdateSettingsRequest $request, AssistantUser $assistantUser): JsonResponse
    {
        return response()->json($assistantUser->saveSettings($request->validated())->data);
    }
}
