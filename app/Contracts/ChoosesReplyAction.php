<?php

namespace App\Contracts;

/**
 * A tool provider whose tools let the assistant choose what they do while replying.
 */
interface ChoosesReplyAction
{
    /**
     * @return ?array<string, mixed>
     */
    public function chosenAction(): ?array;
}
