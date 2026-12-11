<?php

namespace App\Services;

use App\Exceptions\ProviderFailed;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;

/**
 * Talks to discord-api, the service that runs the assistants' Discord bots.
 */
class DiscordService
{
    /**
     * The servers and channels an assistant's bot sees, or null when the
     * assistant has no bot.
     *
     * @return ?array<int, array{id: string, name: string, channels: array<int, array{id: string, name: string}>}>
     *
     * @throws ProviderFailed
     */
    public function guilds(int $assistantId): ?array
    {
        try {
            $response = $this->request(config('ai.discord.timeout'))->get("/assistants/{$assistantId}/discovery");
        } catch (ConnectionException $exception) {
            throw new ProviderFailed('discord-api is unreachable', previous: $exception);
        }

        if ($response->notFound()) {
            return null;
        }

        if ($response->failed()) {
            throw new ProviderFailed('discord-api request failed', previous: $response->toException());
        }

        return $response->json('guilds', []);
    }

    /**
     * Posts a finished video, or why it failed, in a channel.
     *
     * @param  array{replyToMessageId: ?string, videoUrl?: string, failureReason?: ?string}  $delivery
     */
    public function sendVideo(int $assistantId, string $channelId, array $delivery): Response
    {
        return $this->request(config('ai.discord.delivery_timeout'))->post("/assistants/{$assistantId}/channels/{$channelId}/videos", $delivery);
    }

    private function request(int $timeout): PendingRequest
    {
        return Http::baseUrl(config('ai.discord.api_url'))
            ->timeout($timeout)
            ->withHeaders(['X-Internal-Secret' => config('ai.discord.api_secret')]);
    }
}
