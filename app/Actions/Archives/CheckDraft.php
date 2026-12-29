<?php

namespace App\Actions\Archives;

use App\Models\Archives\Draft;
use Illuminate\Support\Str;

/**
 * Finds what a draft states without its document saying it: an excerpt that
 * isn't in the document, numbers missing from the excerpt, and names missing
 * from the document.
 */
class CheckDraft
{
    private const string NUMBER = '/\d+(?:[.,:\/-]\d+)*/';

    /** A capitalised word in the middle of a sentence. */
    private const string NAME = '/(?<=[\p{Ll}\p{N},;)] )\p{Lu}[\p{L}\p{N}]*/u';

    private const string WORD = '/[\p{L}\p{N}]+/u';

    /**
     * @return array{excerptFound: bool, unsupported: list<string>}
     */
    public function handle(Draft $draft, string $documentContent): array
    {
        $numbers = array_diff($this->matches(self::NUMBER, implode(' ', [$draft->title, $draft->content, ...$draft->keywords])), $this->matches(self::NUMBER, $draft->excerpt));
        $words = array_flip($this->matches(self::WORD, Str::lower($documentContent)));
        $names = array_filter($this->matches(self::NAME, $draft->content), fn (string $name) => ! isset($words[Str::lower($name)]));

        return [
            'excerptFound' => str_contains($this->plain($documentContent), $this->plain($draft->excerpt)),
            'unsupported' => array_values(array_unique([...$numbers, ...$names])),
        ];
    }

    /**
     * @return list<string>
     */
    private function matches(string $pattern, string $text): array
    {
        preg_match_all($pattern, $text, $found);

        return $found[0];
    }

    /**
     * The text without its Markdown marks and line breaks, which a copy may leave out.
     */
    private function plain(string $text): string
    {
        return Str::squish(preg_replace('/[*_`#>|\\\\]/', ' ', $text));
    }
}
