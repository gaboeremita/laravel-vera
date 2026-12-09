<?php

namespace App\Enums;

use App\Services\ImageGenProviders\OpenAiCompatibleImageGenProvider;

enum ImageGenProviderFormat: string
{
    case OpenRouter = 'openrouter';
    case OpenAiCompatible = 'openai_compatible';

    public function providerClass(): string
    {
        return match ($this) {
            self::OpenRouter, self::OpenAiCompatible => OpenAiCompatibleImageGenProvider::class,
        };
    }
}
