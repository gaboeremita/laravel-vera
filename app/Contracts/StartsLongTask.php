<?php

namespace App\Contracts;

/**
 * An agent tool that can show the task is a long one, which gives the run more
 * steps from then on.
 */
interface StartsLongTask
{
    public function hasStartedLongTask(): bool;
}
