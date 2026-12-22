<?php

namespace App\DTOs;

use App\Enums\SubagentKind;
use App\Models\Conversations\Message;
use Carbon\CarbonInterface;

/**
 * What a turn that an assistant takes on their own, after their subagents, continues.
 */
class SubagentContinuation
{
    /**
     * @param  Message  $question  the user's message that led to the subagents
     * @param  SubagentKind  $kind  what the subagents that finished did
     * @param  CarbonInterface  $deadline  when the assistant starts nothing new and answers with what they have
     */
    public function __construct(
        public readonly Message $question,
        public readonly SubagentKind $kind,
        public readonly CarbonInterface $deadline,
    ) {}
}
