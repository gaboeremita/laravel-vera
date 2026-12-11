<?php

namespace App\Helpers;

/**
 * Compares the names and ids a model writes with the real ones. Models write
 * them loosely ("pool_terrace", "Pool Terrace"), so case is ignored and
 * spaces, underscores and hyphens count as the same.
 */
class Names
{
    public static function same(string $known, string $written): bool
    {
        return self::normalize($known) === self::normalize($written);
    }

    public static function normalize(string $name): string
    {
        return trim(preg_replace('/[\s_-]+/u', '-', mb_strtolower($name)), '-');
    }
}
