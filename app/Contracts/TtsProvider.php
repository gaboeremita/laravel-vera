<?php

namespace App\Contracts;

use App\Models\Ai\VoiceModel;

interface TtsProvider
{
    public static function fromModel(VoiceModel $voiceModel): static;

    /**
     * @param  array{instructions?: string}  $options  how to say the text, for a service that can be told
     */
    public function synthesize(string $text, ?string $voice = null, array $options = []): string;

    public function contentType(): string;
}
