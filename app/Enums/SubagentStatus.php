<?php

namespace App\Enums;

enum SubagentStatus: string
{
    case Waiting = 'waiting';
    case Working = 'working';
    case Paused = 'paused';
    case Done = 'done';
    case Failed = 'failed';
    case Stopped = 'stopped';

    public function isFinished(): bool
    {
        return ! in_array($this, self::unfinished(), true);
    }

    /**
     * @return list<self>
     */
    public static function unfinished(): array
    {
        return [self::Waiting, self::Working, self::Paused];
    }
}
