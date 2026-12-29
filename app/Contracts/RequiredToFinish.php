<?php

namespace App\Contracts;

/**
 * A tool that is the only way to end a run. A message without a tool call is
 * answered with its reminder, and the run goes on.
 */
interface RequiredToFinish extends GivesWholeReply
{
    public function reminder(): string;
}
