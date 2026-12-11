<?php

namespace App\Contracts;

/**
 * A voice service that can be told how to say a text.
 */
interface SteerableTtsProvider extends TtsProvider
{
    /**
     * How to say the reply, or null when neither the voice model nor the reply says.
     */
    public function speakingInstructions(string $reply): ?string;
}
