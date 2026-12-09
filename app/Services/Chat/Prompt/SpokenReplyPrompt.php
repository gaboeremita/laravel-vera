<?php

namespace App\Services\Chat\Prompt;

use App\Contracts\PromptContributor;
use App\Directors\PromptDirector;
use App\DTOs\ChatTurnContext;

class SpokenReplyPrompt implements PromptContributor
{
    /**
     * A reply that will be spoken gets the voice provider's and voice model's
     * prompts, and leaves out the sections about how written text looks.
     */
    public function contribute(ChatTurnContext $turn, PromptDirector $director): void
    {
        if (! $turn->message->delivery->isSpoken()) {
            $director->except(['voice mode']);

            return;
        }

        $director->except(['style rules', 'OOC mode']);
        if ($turn->message->images === []) {
            $director->except(['image handling']);
        }

        $providerPrompt = $turn->voiceModel?->provider->prompt;
        if ($providerPrompt) {
            $director->append('voice provider prompt', $providerPrompt);

            if (isset($providerPrompt['instructions'])) {
                $director->except(['voice mode']);
            }
        }

        if ($turn->voiceModel?->prompt) {
            $director->append('voice model prompt', $turn->voiceModel->prompt);
        }
    }
}
