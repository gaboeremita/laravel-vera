<?php

namespace App\Enums;

enum AnswerType: string
{
    case Text = 'text';
    case Number = 'number';
    case Date = 'date';
    case DateRange = 'date_range';

    public function isDated(): bool
    {
        return in_array($this, [self::Date, self::DateRange], true);
    }
}
