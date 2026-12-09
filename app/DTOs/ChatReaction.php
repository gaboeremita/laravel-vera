<?php

namespace App\DTOs;

use App\Models\Conversations\Message;

class ChatReaction
{
    /**
     * @param  array{emotion: ?string, intimate: bool, pose: ?string}  $expression
     */
    public function __construct(
        public readonly Message $message,
        public readonly array $expression,
    ) {}
}
