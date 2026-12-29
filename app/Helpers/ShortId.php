<?php

namespace App\Helpers;

use Illuminate\Support\Str;

/**
 * Ids short enough for a model to copy into its reply without mistakes.
 */
class ShortId
{
    public static function make(): string
    {
        return Str::lower(Str::random(6));
    }
}
