<?php

use App\Models\Assistants\Assistant;
use App\Models\Assistants\AssistantUser;
use App\Models\Discord\DiscordChannel;
use App\Models\Discord\DiscordServer;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;

uses(RefreshDatabase::class);

/**
 * @return string the system prompt sent for a message in the channel
 */
function discordSystemPrompt($test, User $user, Assistant $assistant, string $channelId): string
{
    Http::fake(['fake-llm.test/*' => Http::response(finalAnswerResponse('Hello.'))]);

    $test->actingAs($user)
        ->postJson(route('conversations.sendDiscordMessage', $assistant), ['channel_id' => $channelId, 'content' => 'Hi', 'author_username' => 'someone'])
        ->assertOk();

    return collect(Http::recorded()[0][0]['messages'])->firstWhere('role', 'system')['content'];
}

it('tells the assistant which server and channel they are in, what was written for each, and who else is there', function () {
    [$user, $assistant] = setUpAgentAssistant('assistant');
    $server = DiscordServer::create(['discord_guild_id' => 'guild-1', 'name' => 'The Server']);
    $channel = DiscordChannel::create(['discord_server_id' => $server->id, 'discord_channel_id' => 'general', 'name' => 'general']);
    $assistantUser = AssistantUser::where('assistant_id', $assistant->id)->sole();
    $assistantUser->discordServers()->create(['discord_server_id' => $server->id, 'prompt' => ['tone' => 'Calm here']]);
    $assistantUser->discordChannels()->create(['discord_channel_id' => $channel->id, 'prompt' => ['tone' => 'Loud here']]);
    foreach (['Zora', 'Abel'] as $name) {
        AssistantUser::factory()->create(['user_id' => $user->id, 'assistant_id' => Assistant::factory()->create(['name' => $name])->id])
            ->discordChannels()->create(['discord_channel_id' => $channel->id]);
    }

    expect(discordSystemPrompt($this, $user, $assistant, 'general'))->toContain(<<<'TEXT'
    # DISCORD LOCATION
    Server: The Server
    Channel: #general

    # DISCORD SERVER CONTEXT
    Tone: Calm here

    # OTHER DISCORD PARTICIPANTS
    Note: Other AI participants are also active in this channel. You can address them by name in your reply, and they may respond in turn.
    Names: Abel, Zora

    # DISCORD CHANNEL CONTEXT
    Tone: Loud here
    TEXT);
});

it('tells the assistant who a direct message is with', function () {
    [$user, $assistant] = setUpAgentAssistant('assistant');
    $channel = DiscordChannel::create(['discord_channel_id' => 'dm', 'name' => 'A friend']);
    AssistantUser::where('assistant_id', $assistant->id)->sole()->discordChannels()->create(['discord_channel_id' => $channel->id, 'prompt' => ['tone' => 'Warm']]);

    expect(discordSystemPrompt($this, $user, $assistant, 'dm'))->toContain("# DISCORD LOCATION\nDm: A friend\n\n# DISCORD DM CONTEXT\nTone: Warm")
        ->not->toContain('# DISCORD SERVER CONTEXT')
        ->not->toContain('# OTHER DISCORD PARTICIPANTS');
});
