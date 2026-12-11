<?php

namespace App\Services\TtsProviders;

class DeepgramTtsProvider extends HttpTtsProvider
{
    public function contentType(): string
    {
        return 'audio/mpeg';
    }

    protected function requestUrl(?string $voice): string
    {
        return rtrim($this->url, '/').'/'.ltrim($this->model, '/')."?model={$voice}";
    }

    protected function keyHeader(string $apiKey): array
    {
        return ['Authorization' => "Token {$apiKey}"];
    }

    protected function payload(string $text, ?string $voice, array $options): array
    {
        return ['text' => $text];
    }
}
