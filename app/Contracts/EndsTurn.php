<?php

namespace App\Contracts;

/**
 * An agent tool that can end the turn, such as one that has to wait for the
 * user. The model isn't asked to continue after it.
 */
interface EndsTurn
{
    /**
     * The reply the turn ends with, or null while the tool leaves it going.
     */
    public function closingReply(): ?string;
}
