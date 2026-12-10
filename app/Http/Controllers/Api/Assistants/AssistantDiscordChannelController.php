<?php

namespace App\Http\Controllers\Api\Assistants;

use App\Http\Controllers\Controller;
use App\Models\Assistants\AssistantUser;
use App\Models\Discord\DiscordChannel;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * How an assistant takes part in one Discord channel.
 */
class AssistantDiscordChannelController extends Controller
{
    /**
     * Sets when the assistant answers in a server channel; "off" forgets the
     * channel along with the prompt the assistant has for it.
     */
    public function update(Request $request, AssistantUser $assistantUser, string $channelId): JsonResponse
    {
        $triggerMode = $request->validate(['triggerMode' => ['required', 'string', 'in:off,always,mention,mentioned_by_name']])['triggerMode'];
        $channel = DiscordChannel::whereNotNull('discord_server_id')->where('discord_channel_id', $channelId)->firstOrFail();

        if ($triggerMode === 'off') {
            $assistantUser->discordChannels()->where('discord_channel_id', $channel->id)->delete();
        } else {
            $assistantUser->discordChannels()->updateOrCreate(['discord_channel_id' => $channel->id], ['trigger_mode' => $triggerMode]);
        }

        return response()->json(['triggerMode' => $triggerMode]);
    }

    /**
     * A server channel needs a trigger mode first. A direct message has none,
     * so saving its prompt is what adds it.
     */
    public function updatePrompt(Request $request, AssistantUser $assistantUser, string $channelId): JsonResponse
    {
        $validated = $request->validate(['prompt' => ['present', 'array']]);
        $channel = DiscordChannel::where('discord_channel_id', $channelId)->firstOrFail();
        $assistantChannel = $assistantUser->discordChannels()->firstOrNew(['discord_channel_id' => $channel->id]);

        if ($channel->discord_server_id !== null && ! $assistantChannel->exists) {
            return response()->json(['message' => 'Set a trigger mode for this channel before adding a prompt.'], 422);
        }

        $assistantChannel->fill($validated)->save();

        return response()->json(['prompt' => $assistantChannel->prompt]);
    }
}
