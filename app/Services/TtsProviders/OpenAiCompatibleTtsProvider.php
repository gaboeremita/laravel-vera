<?php

namespace App\Services\TtsProviders;

class OpenAiCompatibleTtsProvider extends HttpTtsProvider
{
    protected const int DEFAULT_TIMEOUT = 120;

    public function contentType(): string
    {
        return 'audio/wav';
    }

    protected function payload(string $text, ?string $voice, array $options): array
    {
        return [
            'model' => $this->model,
            'input' => $text,
            'voice' => $voice,
        ];
    }
}
