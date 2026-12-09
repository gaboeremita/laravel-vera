<?php

namespace App\Enums\World;

enum EndingStatus: string
{
    case Pending = 'pending';
    case Written = 'written';
    case Failed = 'failed';
}
