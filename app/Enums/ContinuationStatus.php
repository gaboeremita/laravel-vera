<?php

namespace App\Enums;

enum ContinuationStatus: string
{
    case Writing = 'writing';
    case Done = 'done';
    case Failed = 'failed';
}
