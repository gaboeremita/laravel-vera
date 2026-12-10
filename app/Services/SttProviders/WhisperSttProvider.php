<?php

namespace App\Services\SttProviders;

use App\Contracts\SttProvider;
use App\Exceptions\ProviderFailed;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;

class WhisperSttProvider implements SttProvider
{
    public function __construct(
        private readonly ?string $baseUrl,
        private readonly ?string $model,
        private readonly int $timeout,
    ) {}

    public function transcribe(string $audio, string $filename = 'audio.wav'): string
    {
        if (empty($this->baseUrl) || empty($this->model)) {
            throw new ProviderFailed('STT is not configured (set AI_STT_URL and AI_STT_MODEL).');
        }

        try {
            $response = Http::baseUrl($this->baseUrl)
                ->timeout($this->timeout)
                ->attach('file', $audio, $filename)
                ->post('/inference', [
                    'model' => $this->model,
                ]);
        } catch (ConnectionException $e) {
            throw new ProviderFailed('Failed to connect to whisper.cpp: '.$e->getMessage());
        }

        if ($response->failed()) {
            throw new ProviderFailed('Whisper transcription request failed: '.$response->body());
        }

        $text = $response->json('text');

        if ($text === null) {
            throw new ProviderFailed('Unexpected transcription response from whisper.cpp');
        }

        return trim($text);
    }
}
