<?php

namespace App\DTOs;

use Carbon\CarbonInterface;

/**
 * How much an agent can work before it has to stop.
 */
class RunAllowance
{
    /**
     * @param  bool  $isLongTask  whether it is known from the start to be one, such as a subagent's
     * @param  int  $usedSteps  the steps of the earlier part, when the run goes on with the messages of one that stopped
     * @param  int  $extraSteps  the steps the user gave it on top of its limit
     * @param  ?CarbonInterface  $deadline  when it starts nothing new, or null when only the steps limit it
     */
    public function __construct(
        public readonly bool $isLongTask = false,
        public readonly int $usedSteps = 0,
        public readonly int $extraSteps = 0,
        public readonly ?CarbonInterface $deadline = null,
    ) {}
}
