<?php

namespace App\Enums;

/**
 * Where a message comes from when nobody wrote it in the chat.
 */
enum MessageSource: string
{
    case Idle = 'idle';
    case Subagents = 'subagents';
}
