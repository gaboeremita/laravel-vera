<?php

namespace App\Prompts\Archives;

use App\Prompts\Prompt;

/**
 * Tells an assistant what searching the documents gives them and when to do it.
 */
class SearchDocumentsToolPrompt extends Prompt
{
    public const string QUERY = 'The subject to look up, in a few words of the language of the documents, such as "discount limits for resellers".';

    protected function parts(): array
    {
        return [
            <<<'TEXT'
                Searches your documents: the rules, goals, decisions and definitions you work with. The entries you already have were chosen by how close they are to the message or task, so what a later step needs can be missing from them.
                Search before you ask the user for a rule or a limit, and before you judge a result or recommend something, since the matter may already be decided. Search one subject at a time. When nothing fits, search once more with other words, and then say that the documents have nothing about it.
                TEXT,
        ];
    }
}
