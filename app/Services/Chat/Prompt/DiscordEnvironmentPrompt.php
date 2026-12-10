<?php

namespace App\Services\Chat\Prompt;

use App\Contracts\PromptContributor;
use App\Directors\PromptDirector;
use App\DTOs\ChatTurnContext;
use App\Models\Assistants\AssistantUser;
use App\Models\Discord\AssistantDiscordChannel;
use App\Models\Discord\DiscordChannel;

class DiscordEnvironmentPrompt implements PromptContributor
{
    /**
     * Where on Discord the conversation happens, what the user wrote for the
     * assistant there, and which other assistants are set up in the channel.
     */
    public function contribute(ChatTurnContext $turn, PromptDirector $director): void
    {
        $channel = DiscordChannel::with('server')->where('discord_channel_id', $turn->conversation()->discord_channel_id)->first();
        if ($channel === null) {
            return;
        }

        $assistantUser = $turn->message->assistantUser;
        $channelPrompt = $assistantUser->discordChannels()->where('discord_channel_id', $channel->id)->first()?->prompt;

        if ($channel->server === null) {
            $this->add($director, 'discord location', ['dm' => $channel->name]);
            $this->add($director, 'discord dm context', $channelPrompt);

            return;
        }

        $this->add($director, 'discord location', ['server' => $channel->server->name, 'channel' => "#{$channel->name}"]);
        $this->add($director, 'discord server context', $assistantUser->discordServers()->where('discord_server_id', $channel->discord_server_id)->first()?->prompt);

        $others = $this->othersIn($channel, $assistantUser);
        if ($others !== []) {
            $this->add($director, 'other discord participants', [
                'note' => 'Other AI participants are also active in this channel. You can address them by name in your reply, and they may respond in turn.',
                'names' => $others,
            ]);
        }

        $this->add($director, 'discord channel context', $channelPrompt);
    }

    /**
     * @param  ?array<string, mixed>  $content
     */
    private function add(PromptDirector $director, string $key, ?array $content): void
    {
        if (! empty($content)) {
            $director->addOccasional($key, $content);
        }
    }

    /**
     * @return array<int, string> the names of the other assistants set up in the channel
     */
    private function othersIn(DiscordChannel $channel, AssistantUser $assistantUser): array
    {
        return AssistantDiscordChannel::where('discord_channel_id', $channel->id)
            ->where('assistant_user_id', '!=', $assistantUser->id)
            ->with('assistantUser.assistant')
            ->get()
            ->pluck('assistantUser.assistant.name')
            ->unique()
            ->sort()
            ->values()
            ->all();
    }
}
