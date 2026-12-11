<?php

use App\Models\Assistants\AssistantUser;
use App\Models\Discord\DiscordChannel;
use App\Models\Discord\DiscordServer;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->assistantUser = AssistantUser::factory()->create();
    $this->server = DiscordServer::create(['discord_guild_id' => 'guild-1', 'name' => 'The Server']);
    $this->general = DiscordChannel::create(['discord_server_id' => $this->server->id, 'discord_channel_id' => 'general', 'name' => 'general']);
    $this->directMessage = DiscordChannel::create(['discord_channel_id' => 'dm', 'name' => 'A friend']);
    $this->actingAs($this->assistantUser->user);
});

it('sets and changes when the assistant answers in a channel', function () {
    $route = route('discord.channels.update', ['assistant' => $this->assistantUser->assistant_id, 'channelId' => 'general']);

    $this->putJson($route, ['triggerMode' => 'mention'])->assertSuccessful()->assertJsonPath('triggerMode', 'mention');
    $this->putJson($route, ['triggerMode' => 'always'])->assertSuccessful();

    expect($this->assistantUser->discordChannels()->sole())
        ->discord_channel_id->toBe($this->general->id)
        ->trigger_mode->toBe('always');
});

it('leaves the other channels and the direct messages as they are', function (string $triggerMode) {
    $random = DiscordChannel::create(['discord_server_id' => $this->server->id, 'discord_channel_id' => 'random', 'name' => 'random']);
    $this->assistantUser->discordChannels()->createMany([
        ['discord_channel_id' => $this->general->id, 'trigger_mode' => 'mention'],
        ['discord_channel_id' => $random->id, 'trigger_mode' => 'always', 'prompt' => ['tone' => 'Loud']],
        ['discord_channel_id' => $this->directMessage->id, 'prompt' => ['tone' => 'Warm']],
    ]);

    $this->putJson(route('discord.channels.update', ['assistant' => $this->assistantUser->assistant_id, 'channelId' => 'general']), ['triggerMode' => $triggerMode])->assertSuccessful();

    $others = $this->assistantUser->discordChannels()->where('discord_channel_id', '!=', $this->general->id)->orderBy('id')->get();
    expect($others->pluck('prompt')->all())->toBe([['tone' => 'Loud'], ['tone' => 'Warm']])
        ->and($others->pluck('trigger_mode')->all())->toBe(['always', null]);
})->with(['off', 'always']);

it('forgets a channel that is turned off', function () {
    $this->assistantUser->discordChannels()->create(['discord_channel_id' => $this->general->id, 'trigger_mode' => 'mention', 'prompt' => ['tone' => 'Dry']]);
    $otherAssistant = AssistantUser::factory()->create();
    $otherAssistant->discordChannels()->create(['discord_channel_id' => $this->general->id, 'trigger_mode' => 'mention']);

    $this->putJson(route('discord.channels.update', ['assistant' => $this->assistantUser->assistant_id, 'channelId' => 'general']), ['triggerMode' => 'off'])->assertSuccessful();

    expect($this->assistantUser->discordChannels()->count())->toBe(0)
        ->and($otherAssistant->discordChannels()->count())->toBe(1);
});

it('rejects an unknown trigger mode', function () {
    $this->putJson(route('discord.channels.update', ['assistant' => $this->assistantUser->assistant_id, 'channelId' => 'general']), ['triggerMode' => 'sometimes'])
        ->assertUnprocessable()
        ->assertJsonValidationErrors('triggerMode');

    expect($this->assistantUser->discordChannels()->count())->toBe(0);
});

it('has no trigger mode for a direct message or an unknown channel', function (string $channelId) {
    $this->putJson(route('discord.channels.update', ['assistant' => $this->assistantUser->assistant_id, 'channelId' => $channelId]), ['triggerMode' => 'always'])->assertNotFound();

    expect($this->assistantUser->discordChannels()->count())->toBe(0);
})->with(['dm', 'unknown']);

it('saves the prompt of a direct message', function () {
    $this->putJson(route('discord.channels.updatePrompt', ['assistant' => $this->assistantUser->assistant_id, 'channelId' => 'dm']), ['prompt' => ['tone' => 'Warm']])
        ->assertSuccessful()
        ->assertJsonPath('prompt', ['tone' => 'Warm']);

    expect($this->assistantUser->discordChannels()->sole())
        ->discord_channel_id->toBe($this->directMessage->id)
        ->prompt->toBe(['tone' => 'Warm']);
});

it('saves the prompt of a server channel once it has a trigger mode', function () {
    $route = route('discord.channels.updatePrompt', ['assistant' => $this->assistantUser->assistant_id, 'channelId' => 'general']);

    $this->putJson($route, ['prompt' => ['tone' => 'Dry']])->assertUnprocessable()->assertJsonPath('message', 'Set a trigger mode for this channel before adding a prompt.');

    $this->assistantUser->discordChannels()->create(['discord_channel_id' => $this->general->id, 'trigger_mode' => 'mention']);
    $this->putJson($route, ['prompt' => ['tone' => 'Dry']])->assertSuccessful();

    expect($this->assistantUser->discordChannels()->sole())
        ->trigger_mode->toBe('mention')
        ->prompt->toBe(['tone' => 'Dry']);
});

it('returns 404 for an assistant the user doesn\'t have', function () {
    $this->actingAs(AssistantUser::factory()->create()->user)
        ->putJson(route('discord.channels.update', ['assistant' => $this->assistantUser->assistant_id, 'channelId' => 'general']), ['triggerMode' => 'always'])
        ->assertNotFound();
});
