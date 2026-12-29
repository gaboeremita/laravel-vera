<?php

namespace App\Prompts\AvatarBackground;

use App\Prompts\Prompt;

/**
 * The request for the background a new conversation opens with.
 */
class OpeningScenePrompt extends Prompt
{
    public function __construct(private readonly string $openingMessage) {}

    protected function parts(): array
    {
        return [
            'The place where this conversation opens. The user sees it behind you as soon as they enter, so it should show them where the two of you are.',
            'Take the place from your opening message. When it names none, use the place your description says you are usually found, and when that names none either, choose the kind of place where someone with your role and personality would receive a visitor.',
            $this->tagged('opening_message', $this->openingMessage),
        ];
    }
}
