<?php

namespace App\Enums;

/**
 * What the chat can show while an assistant writes it.
 */
enum LiveText: string
{
    case Thinking = 'thinking';
    case Reply = 'reply';
}
