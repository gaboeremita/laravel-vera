<?php

namespace App\Http\Controllers\Api;

use App\Enums\AssistantMode;
use App\Enums\Theme;
use App\Http\Controllers\Controller;
use App\Models\Ai\AiModel;
use App\Models\Discord\AssistantDiscordChannel;
use App\Models\Discord\DiscordChannel;
use App\Models\Discord\DiscordServer;
use App\Traits\ResolvesAssistantUser;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Enum;

class SettingsController extends Controller
{
    use ResolvesAssistantUser;

    public function show(Request $request, int $assistant): JsonResponse
    {
        $assistantUser = $this->resolveAssistantUser($request, $assistant);
        $settings = $assistantUser->settings;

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
            'selected_theme' => $settings?->data['theme'] ?? 'default',
            'available_themes' => array_column(Theme::cases(), 'value'),
            'ai_model_id' => $settings?->data['ai_model_id'] ?? null,
            'image_gen_model_id' => $settings?->data['image_gen_model_id'] ?? null,
            'video_gen_model_id' => $settings?->data['video_gen_model_id'] ?? null,
            'tts_model_id' => $settings?->data['tts_model_id'] ?? null,
            'tts_voice' => $settings?->data['tts_voice'] ?? null,
            'discordVoiceResponseMode' => $settings?->data['discordVoiceResponseMode'] ?? 'both',
            'discord_channels' => $discordChannels,
        ]);
    }

    public function updateDiscord(Request $request, int $assistant): JsonResponse
    {
        $validated = $request->validate([
            'channels' => ['present', 'array'],
            'channels.*.guild_id' => ['required', 'string'],
            'channels.*.guild_name' => ['required', 'string'],
            'channels.*.channel_id' => ['required', 'string'],
            'channels.*.channel_name' => ['required', 'string'],
            'channels.*.trigger_mode' => ['required', 'string', 'in:always,mention,mentioned_by_name'],
        ]);

        $assistantUser = $this->resolveAssistantUser($request, $assistant);

        $discordChannelIds = [];

        foreach ($validated['channels'] as $channel) {
            $server = DiscordServer::updateOrCreate(
                ['discord_guild_id' => $channel['guild_id']],
                ['name' => $channel['guild_name']],
            );

            $discordChannel = DiscordChannel::updateOrCreate(
                ['discord_channel_id' => $channel['channel_id']],
                ['discord_server_id' => $server->id, 'name' => $channel['channel_name']],
            );

            AssistantDiscordChannel::updateOrCreate(
                ['assistant_user_id' => $assistantUser->id, 'discord_channel_id' => $discordChannel->id],
                ['trigger_mode' => $channel['trigger_mode']],
            );

            $discordChannelIds[] = $discordChannel->id;
        }

        $assistantUser->discordChannels()
            ->whereNotIn('discord_channel_id', $discordChannelIds)
            ->delete();

        return response()->json(['discord_channels' => $validated['channels']]);
    }

    public function selectModel(Request $request, int $assistant): JsonResponse
    {
        $validated = $request->validate([
            'ai_model_id' => ['nullable', 'integer', 'exists:ai_models,id'],
        ]);

        $assistantUser = $this->resolveAssistantUser($request, $assistant);

        if ($validated['ai_model_id'] && $assistantUser->assistant->mode === AssistantMode::Agent) {
            $supportsTools = AiModel::whereKey($validated['ai_model_id'])->value('supports_tools');

            if (! $supportsTools) {
                return response()->json(['message' => 'This assistant is in agent mode and requires a model that supports tool-calling.'], 422);
            }
        }

        $assistantUser->saveSettings($validated);

        return response()->json(['ai_model_id' => $validated['ai_model_id']]);
    }

    public function selectImageGenModel(Request $request, int $assistant): JsonResponse
    {
        $validated = $request->validate([
            'image_gen_model_id' => [
                'nullable',
                'integer',
                Rule::exists('image_gen_models', 'id')->where(fn ($q) => $q->whereIn('provider_id', $request->user()->imageGenProviders()->select('id'))),
            ],
        ]);

        $this->resolveAssistantUser($request, $assistant)->saveSettings($validated);

        return response()->json(['image_gen_model_id' => $validated['image_gen_model_id']]);
    }

    public function selectVideoGenModel(Request $request, int $assistant): JsonResponse
    {
        $validated = $request->validate([
            'video_gen_model_id' => [
                'nullable',
                'integer',
                Rule::exists('video_gen_models', 'id')->where(fn ($q) => $q->whereIn('provider_id', $request->user()->videoGenProviders()->select('id'))),
            ],
        ]);

        $this->resolveAssistantUser($request, $assistant)->saveSettings($validated);

        return response()->json(['video_gen_model_id' => $validated['video_gen_model_id']]);
    }

    public function selectVoiceModel(Request $request, int $assistant): JsonResponse
    {
        $validated = $request->validate([
            'tts_model_id' => [
                'nullable',
                'integer',
                Rule::exists('voice_models', 'id')->where(fn ($q) => $q->whereIn('provider_id', $request->user()->voiceProviders()->select('id'))),
            ],
        ]);

        $this->resolveAssistantUser($request, $assistant)->saveSettings($validated);

        return response()->json(['tts_model_id' => $validated['tts_model_id']]);
    }

    public function updateVoice(Request $request, int $assistant): JsonResponse
    {
        $validated = $request->validate([
            'tts_voice' => ['nullable', 'string', 'max:100'],
        ]);

        $this->resolveAssistantUser($request, $assistant)->saveSettings($validated);

        return response()->json(['tts_voice' => $validated['tts_voice']]);
    }

    public function update(Request $request, int $assistant): JsonResponse
    {
        $validated = $request->validate([
            'theme' => ['sometimes', 'string', new Enum(Theme::class)],
            'discordVoiceResponseMode' => ['sometimes', 'string', 'in:both,voiceOnly,textOnly'],
        ]);

        $settings = $this->resolveAssistantUser($request, $assistant)->saveSettings($validated);

        return response()->json($settings->data);
    }
}
