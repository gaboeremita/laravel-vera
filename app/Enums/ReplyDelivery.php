<?php

namespace App\Enums;

enum ReplyDelivery: string
{
    case Text = 'text';

    /**
     * Spoken by the client, which synthesizes the reply with the TTS instructions it gets back.
     */
    case LiveVoice = 'live_voice';

    /**
     * Spoken by the server, which sends the synthesized audio with the reply.
     */
    case VoiceMessage = 'voice_message';

    public function isSpoken(): bool
    {
        return $this !== self::Text;
    }
}
