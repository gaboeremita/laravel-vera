<?php

namespace App\Services\TtsProviders;

use App\Contracts\SteerableTtsProvider;

class OpenAiTtsProvider extends HttpTtsProvider implements SteerableTtsProvider
{
    public function contentType(): string
    {
        return 'audio/wav';
    }

    public function speakingInstructions(string $reply): ?string
    {
        $emotion = preg_match('/^\[(?:emotion|pose):\s*[\'\"]?([^\]\'\"]+)[\'\"]?\]/i', $reply, $matches) ? trim($matches[1]) : null;

        $instructions = array_filter([
            $this->prompt['tts instructions'] ?? null,
            $emotion ? "Emotion: {$emotion}" : null,
        ]);

        return $instructions ? implode("\n", $instructions) : null;
    }

    protected function payload(string $text, ?string $voice, array $options): array
    {
        return [
            'model' => $this->model,
            'input' => $text,
            'voice' => $voice,
            ...(filled($options['instructions'] ?? null) ? ['instructions' => $options['instructions']] : []),
        ];
    }
}
