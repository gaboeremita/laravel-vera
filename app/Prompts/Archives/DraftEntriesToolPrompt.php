<?php

namespace App\Prompts\Archives;

use App\Prompts\Prompt;

/**
 * What the tool that receives the drafted entries says about itself and its fields.
 */
class DraftEntriesToolPrompt extends Prompt
{
    public const string ENTRIES = 'The entries, in the order of the document. Empty when this part has nothing to know, such as a table of contents.';

    public const string TITLE = 'Names the subject, in 100 characters at most.';

    public const string CONTENT = 'The entry, in plain prose.';

    public const string KEYWORDS = 'Words someone would search for it with.';

    public const string TAGS = 'The topics it belongs to, in lowercase with hyphens.';

    public const string EXCERPT = 'The text of the document it comes from, copied word for word.';

    protected function parts(): array
    {
        return ['Receives every entry written from this part of the document.'];
    }
}
