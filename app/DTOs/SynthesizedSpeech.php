<?php

namespace App\DTOs;

class SynthesizedSpeech
{
    public function __construct(
        public readonly string $audio,
        public readonly string $contentType,
    ) {}
}
