<?php

namespace App\Enums;

enum DraftingStatus: string
{
    case Drafting = 'drafting';
    case Drafted = 'drafted';
    case Failed = 'failed';
}
