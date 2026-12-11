<?php

namespace App\Contracts;

use App\DTOs\ChatTurnContext;

/**
 * A tool provider whose tools change something the client shows after the reply.
 */
interface ReportsTurnOutcome
{
    /**
     * @param  string  $reply  the reply as the model wrote it, tags included
     * @return array<string, mixed> fields added to the reply sent to the client
     */
    public function outcome(ChatTurnContext $turn, string $reply): array;
}
