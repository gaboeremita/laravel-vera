<?php

namespace App\Enums;

/**
 * What an agent ran out of before it finished.
 */
enum RunLimit: string
{
    case Steps = 'steps';
    case Time = 'time';
    case Attempts = 'attempts';

    /**
     * Completes a sentence such as "It stopped after using ...".
     */
    public function used(int $steps): string
    {
        return match ($this) {
            self::Steps => "all {$steps} steps",
            self::Time => 'all the time it had',
            self::Attempts => 'all its attempts at a tool call that kept failing',
        };
    }
}
