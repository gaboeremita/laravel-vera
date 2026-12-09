<?php

namespace App\Actions\Voice;

use App\Contracts\TtsProvider;
use App\DTOs\SynthesizedSpeech;
use App\Models\Assistants\AssistantUser;
use App\Services\TtsProviders\TtsManager;

class SynthesizeSpeech
{
    private const REPLY_LENGTH = 200;

    public function __construct(private readonly TtsManager $ttsManager) {}

    /**
     * @param  ?string  $instructions  how to say it, as the voice provider reads it from the model's reply
     */
    public function handle(TtsProvider $tts, string $text, ?string $voice, ?string $instructions = null): SynthesizedSpeech
    {
        $audio = $tts->synthesize(
            text: $text,
            voice: $voice,
            options: filled($instructions) ? ['instructions' => $instructions] : [],
        );

        return new SynthesizedSpeech($audio, $tts->contentType());
    }

    /**
     * Says the start of a chat reply in the assistant's voice, leaving out
     * leading tags and narrated actions.
     */
    public function reply(AssistantUser $assistantUser, string $reply, ?string $instructions = null): SynthesizedSpeech
    {
        return $this->handle(
            $this->ttsManager->forAssistantUser($assistantUser),
            mb_substr($this->speakable($reply), 0, self::REPLY_LENGTH),
            $this->ttsManager->resolveVoice($assistantUser),
            $instructions,
        );
    }

    private function speakable(string $text): string
    {
        $text = preg_replace('/\A(?:\s*\[[^\]\r\n]+\])+\s*/u', ' ', $text);
        $text = preg_replace('/\*+[^*]+\*+/', ' ', $text);
        $text = preg_replace('/[ \t]+/', ' ', $text);
        $text = preg_replace('/\n{2,}/', "\n", $text);

        return trim($text);
    }
}
