<?php

namespace App\Actions\World\Creator;

use App\DTOs\World\CreatorModeState;
use App\Models\Conversations\Conversation;
use App\Models\World\World;
use Illuminate\Support\Facades\Hash;

class ApplyCreatorMode
{
    private const ACTIVATED = 'Creator mode is on.';

    public function __construct(private readonly CreatorModeTags $tags) {}

    /**
     * Turns creator mode on for the conversation when the message carries
     * the world's creator password, and reads the creator commands in it.
     */
    public function handle(World $world, Conversation $conversation, string $content): CreatorModeState
    {
        $password = $this->tags->password($content);
        $notice = $password !== null ? $this->activate($world, $conversation, $password) : null;
        $active = $conversation->creator_mode_at !== null;
        $withoutActivations = $this->tags->withoutActivations($content, $notice === self::ACTIVATED);

        return new CreatorModeState(
            content: $withoutActivations,
            active: $active,
            notice: $notice,
            creatorTurn: $active && $this->tags->hasCommand($content),
            onlyActivation: $password !== null && $notice !== self::ACTIVATED && trim($withoutActivations) === '',
        );
    }

    /**
     * @return string the notice the player sees
     */
    private function activate(World $world, Conversation $conversation, string $password): string
    {
        $hash = $world->creator_password;
        if ($hash === null) {
            return 'Set a creator password for this world first.';
        }
        if (! Hash::check($password, $hash)) {
            return 'Creator mode didn\'t activate.';
        }

        $conversation->update(['creator_mode_at' => $conversation->creator_mode_at ?? now()]);

        return self::ACTIVATED;
    }
}
