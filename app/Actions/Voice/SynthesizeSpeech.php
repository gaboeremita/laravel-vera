<?php

namespace App\Actions\Voice;

use App\DTOs\SynthesizedSpeech;
use App\Helpers\CitedText;
use App\Models\Assistants\AssistantUser;
use App\Services\TtsProviders\TtsManager;

class SynthesizeSpeech
{
    private const REPLY_LENGTH = 200;

    public function __construct(private readonly TtsManager $ttsManager) {}

    /**
     * Says the text in the voice chosen for the assistant, without its citations.
     *
     * @param  ?string  $instructions  how to say it, as the voice provider reads it from the model's reply
     */
    public function handle(AssistantUser $assistantUser, string $text, ?string $instructions = null): SynthesizedSpeech
    {
        return $this->say($assistantUser, CitedText::withoutCitations($text), $instructions);
    }

    /**
     * Says the start of a chat reply in the assistant's voice, leaving out
     * citations, leading tags and narrated actions.
     */
    public function reply(AssistantUser $assistantUser, string $reply, ?string $instructions = null): SynthesizedSpeech
    {
        return $this->say($assistantUser, mb_substr($this->speakable(CitedText::withoutCitations($reply)), 0, self::REPLY_LENGTH), $instructions);
    }

    private function say(AssistantUser $assistantUser, string $text, ?string $instructions): SynthesizedSpeech
    {
        $voiceModel = $this->ttsManager->selectedModel($assistantUser);
        $tts = $this->ttsManager->forModel($voiceModel);

        $audio = $tts->synthesize(
            text: $text,
            voice: $this->ttsManager->selectedVoice($assistantUser, $voiceModel),
            options: filled($instructions) ? ['instructions' => $instructions] : [],
        );

        return new SynthesizedSpeech($audio, $tts->contentType());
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
