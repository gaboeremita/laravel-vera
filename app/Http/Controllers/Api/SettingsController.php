<?php

namespace App\Http\Controllers\Api;

use App\Actions\Assistants\SaveBranding;
use App\Enums\Theme;
use App\Http\Controllers\Controller;
use App\Http\Requests\UpdateSettingsRequest;
use App\Models\Assistants\AssistantUser;
use App\Models\Discord\AssistantDiscordChannel;
use App\Models\Settings;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Arr;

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
            'subagents_model_id' => $settings['subagents_model_id'] ?? null,
            'reviewer_model_id' => $settings['reviewer_model_id'] ?? null,
            'image_gen_model_id' => $settings['image_gen_model_id'] ?? null,
            'video_gen_model_id' => $settings['video_gen_model_id'] ?? null,
            'tts_model_id' => $settings['tts_model_id'] ?? null,
            'tts_voice' => $settings['tts_voice'] ?? null,
            'discordVoiceResponseMode' => $settings['discordVoiceResponseMode'] ?? 'both',
            'discord_channels' => $discordChannels,
            'streaming' => ($assistantUser->settings ?? new Settings)->streaming(),
            'branding' => ($assistantUser->settings ?? new Settings)->branding(),
        ]);
    }

    public function update(UpdateSettingsRequest $request, AssistantUser $assistantUser, SaveBranding $saveBranding): JsonResponse
    {
        $validated = $request->validated();

        if (isset($validated['branding'])) {
            $saveBranding->handle($assistantUser, $validated['branding']);
        }
        $settings = $assistantUser->saveSettings(Arr::except($validated, 'branding'));

        return response()->json([...$settings->data, 'streaming' => $settings->streaming(), 'branding' => $settings->branding()]);
    }
}
