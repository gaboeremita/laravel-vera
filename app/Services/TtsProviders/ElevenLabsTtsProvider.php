<?php

namespace App\Services\TtsProviders;

class ElevenLabsTtsProvider extends HttpTtsProvider
{
    public function contentType(): string
    {
        return 'audio/mpeg';
    }

    protected function requestUrl(?string $voice): string
    {
        return rtrim($this->url, '/')."/{$voice}";
    }

    protected function keyHeader(string $apiKey): array
    {
        return ['xi-api-key' => $apiKey];
    }

    protected function payload(string $text, ?string $voice, array $options): array
    {
        return [
            'text' => $text,
            'model_id' => $this->model,
        ];
    }
}
