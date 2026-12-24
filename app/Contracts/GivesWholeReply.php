<?php

namespace App\Contracts;

/**
 * A tool whose closing reply is all the user reads. What the model wrote on
 * the way to it is kept with its thinking.
 */
interface GivesWholeReply extends EndsTurn
{
    /**
     * The arguments that hand in a reply the model wrote as a message, or null
     * when the reply isn't one this tool gives.
     *
     * @return array<string, mixed>|null
     */
    public function argumentsFor(string $reply): ?array;
}
