<?php

use App\Exceptions\ProviderFailed;
use App\Models\Assistants\AssistantUser;
use App\Models\Discord\DiscordChannel;
use App\Models\Discord\DiscordServer;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Exceptions;
use Illuminate\Support\Facades\Http;

uses(RefreshDatabase::class);

beforeEach(function () {
    config(['ai.discord.api_url' => 'http://discord-api.test', 'ai.discord.api_secret' => 'secret']);
    $this->assistantUser = AssistantUser::factory()->create();
    $this->actingAs($this->assistantUser->user);
    $this->route = route('discord.discovery', ['assistant' => $this->assistantUser->assistant_id]);
});

it('lists the servers the bot sees with the settings the assistant has for each', function () {
    Http::fake(['discord-api.test/*' => Http::response(['guilds' => [
        ['id' => 'guild-1', 'name' => 'The Server', 'channels' => [['id' => 'general', 'name' => 'general'], ['id' => 'random', 'name' => 'random']]],
    ]])]);
    $server = DiscordServer::create(['discord_guild_id' => 'guild-1', 'name' => 'Old name']);
    $general = DiscordChannel::create(['discord_server_id' => $server->id, 'discord_channel_id' => 'general', 'name' => 'general']);
    $directMessage = DiscordChannel::create(['discord_channel_id' => 'dm', 'name' => 'A friend']);
    $this->assistantUser->discordServers()->create(['discord_server_id' => $server->id, 'prompt' => ['tone' => 'Calm']]);
    $this->assistantUser->discordChannels()->createMany([
        ['discord_channel_id' => $general->id, 'trigger_mode' => 'mention', 'prompt' => ['tone' => 'Loud']],
        ['discord_channel_id' => $directMessage->id, 'prompt' => ['tone' => 'Warm']],
    ]);

    $this->getJson($this->route)->assertSuccessful()->assertExactJson([
        'guilds' => [[
            'id' => 'guild-1',
            'name' => 'The Server',
            'prompt' => ['tone' => 'Calm'],
            'channels' => [
                ['id' => 'general', 'name' => 'general', 'trigger_mode' => 'mention', 'prompt' => ['tone' => 'Loud']],
                ['id' => 'random', 'name' => 'random', 'trigger_mode' => 'off', 'prompt' => []],
            ],
        ]],
        'dms' => [['id' => 'dm', 'name' => 'A friend', 'prompt' => ['tone' => 'Warm']]],
    ]);

    expect($server->fresh()->name)->toBe('The Server');
    Http::assertSent(fn (Request $request) => $request->url() === "http://discord-api.test/assistants/{$this->assistantUser->assistant_id}/discovery"
        && $request->header('X-Internal-Secret') === ['secret']);
});

it('says so when the assistant has no bot', function () {
    Http::fake(['discord-api.test/*' => Http::response(status: 404)]);

    $this->getJson($this->route)->assertSuccessful()->assertJson(['guilds' => [], 'message' => 'No Discord bot configured for this assistant']);
});

it('answers 502 and reports it when discord-api cannot answer', function (Closure $answer, string $message) {
    Exceptions::fake();
    Http::fake(['discord-api.test/*' => $answer]);

    $this->getJson($this->route)->assertStatus(502)->assertJsonPath('message', $message);

    Exceptions::assertReported(fn (ProviderFailed $exception) => $exception->getMessage() === $message);
})->with([
    'unreachable' => [fn () => fn () => throw new ConnectionException('down'), 'discord-api is unreachable'],
    'crashed' => [fn () => fn () => Http::response('oops', 500), 'discord-api request failed'],
]);

it('does not pass off an error in the app as an unreachable discord-api', function () {
    Exceptions::fake();
    Http::fake(['discord-api.test/*' => fn () => throw new LogicException('bug')]);

    $this->getJson($this->route)->assertInternalServerError();

    Exceptions::assertReported(LogicException::class);
});
