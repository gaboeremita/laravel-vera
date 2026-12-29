<?php

namespace App\Helpers;

use Illuminate\Support\Str;

/**
 * Reads the citations in what an assistant wrote: a mark such as [^k3f9a2]
 * beside a statement, and after the text a paragraph that starts with
 * "[^k3f9a2]:" and describes the source.
 */
class CitedText
{
    private const string MARK = '/\[\^([^\]\s]+)\](?!:)/';

    private const string DESCRIPTION = '/^\[\^([^\]\s]+)\]:/m';

    private const string WHOLE_DESCRIPTION = '/^\[\^[^\]\s]+\]:.*(?:\n(?!\[\^|\s*$).+)*/m';

    /**
     * @return list<string> the ids of the sources that statements name
     */
    public static function marked(string $text): array
    {
        return Str::matchAll(self::MARK, $text)->unique()->values()->all();
    }

    /**
     * @return list<string> the ids of the sources that are described
     */
    public static function described(string $text): array
    {
        return Str::matchAll(self::DESCRIPTION, $text)->unique()->values()->all();
    }

    public static function withoutCitations(string $text): string
    {
        return rtrim(preg_replace([self::WHOLE_DESCRIPTION, self::MARK], '', $text));
    }
}
