<?php

namespace App\Services\TtsProviders;

use App\Contracts\TtsProvider;
use App\Exceptions\ProviderFailed;
use App\Models\Ai\VoiceModel;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;

/**
 * Sends the text to a voice service in one HTTP request that answers with the audio.
 */
abstract class HttpTtsProvider implements TtsProvider
{
    protected const int DEFAULT_TIMEOUT = 30;

    /**
     * @param  array<string, mixed>  $prompt  the voice model's prompt sections by name
     */
    final public function __construct(
        protected readonly string $url,
        protected readonly string $model,
        private readonly ?string $apiKey,
        private readonly ?string $defaultVoice,
        private readonly int $timeout,
        protected readonly array $prompt,
    ) {}

    public static function fromModel(VoiceModel $voiceModel): static
    {
        $provider = $voiceModel->provider;

        return new static(
            url: $provider->url,
            model: $voiceModel->endpoint,
            apiKey: $provider->api_key,
            defaultVoice: $voiceModel->voices[0] ?? null,
            timeout: (int) ($voiceModel->config['timeout'] ?? static::DEFAULT_TIMEOUT),
            prompt: $voiceModel->prompt ?? [],
        );
    }

    public function synthesize(string $text, ?string $voice = null, array $options = []): string
    {
        $voice ??= $this->defaultVoice;

        try {
            $response = Http::timeout($this->timeout)
                ->withHeaders($this->apiKey ? $this->keyHeader($this->apiKey) : [])
                ->post($this->requestUrl($voice), $this->payload($text, $voice, $options));
        } catch (ConnectionException $e) {
            throw new ProviderFailed('Failed to connect to TTS provider: '.$e->getMessage(), previous: $e);
        }

        if ($response->failed()) {
            throw new ProviderFailed('TTS synthesis request failed: '.$response->body());
        }

        return $response->body();
    }

    protected function requestUrl(?string $voice): string
    {
        return $this->url;
    }

    /**
     * @return array<string, string>
     */
    protected function keyHeader(string $apiKey): array
    {
        return ['Authorization' => "Bearer {$apiKey}"];
    }

    /**
     * @param  array{instructions?: string}  $options
     * @return array<string, mixed>
     */
    abstract protected function payload(string $text, ?string $voice, array $options): array;
}
