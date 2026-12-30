<?php

namespace App\Prompts\AgentLoop;

use App\Prompts\Prompt;
use App\Services\AgentLoop\NeededResult;

/**
 * Tells an agent what happens to the text it writes with a tool call, and when
 * its turn goes on after one.
 */
class ReplyWithToolCallsPrompt extends Prompt
{
    protected function parts(): array
    {
        $field = NeededResult::FIELD;

        return ["Respond to the user in natural language. The user reads the text you write alongside a tool call as part of your reply, so write there only what belongs in it. With each call, {$field} says whether you have to read its result before you can finish your reply. Set it to false when the call only does something, such as recording a change: write your whole reply in that same message, because your turn ends with it. Set it to true when your reply depends on the result, such as a lookup: you get the result and go on. What you write then is added below the text the user already has, so write only what is new."];
    }
}
