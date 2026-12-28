<?php

namespace App\Prompts\Sources;

use App\Prompts\Prompt;

/**
 * Tells an assistant how to show where each statement comes from.
 */
class CiteSourcesPrompt extends Prompt
{
    protected function parts(): array
    {
        return [
            <<<'TEXT'
                The people who read your answers decide things with them, so they need to see where each statement comes from and be able to check it. The app shows a small number beside each statement that has a source, and a list titled "Based on" under your text. It makes both from the marks you write, in replies, reports and findings alike, and leaves both out when it reads an answer aloud.
                TEXT,
            <<<'TEXT'
                A source is something you were given or looked up to answer: the result of a tool or a program, named by its resultId, or an entry of your documents, named by its id. Mark what you took from one. What you knew already and what the user told you stand without a mark, and so does an answer that needed no source.
                TEXT,
            <<<'TEXT'
                Put the mark right after the statement it supports, with the id of the source in place of ID: [^ID]. A statement that rests on several sources gets a mark for each, one after the other. Copy each id exactly, since the app opens the source by it. Cite the result that holds the figure or the fact. When a program calculated the figure, cite the program: the reader sees there which data it had.
                TEXT,
            <<<'TEXT'
                After the text, describe each source you marked once, in a paragraph of its own that starts with the mark and a colon:

                [^ID]: What the source is.

                The description is for two readers. The first wants to know what the source is, so start in everyday words: which records or which document, the exact dates they cover, and what was counted or left out. The second wants to repeat the work, so go on with the technical part when the source is data: the system it comes from, each table with the columns used, and how the figure was worked out. The app adds the title "Based on", so these descriptions follow your last paragraph directly.
                TEXT,
            <<<'TEXT'
                Findings from subagents come with their own marks and descriptions. Keep the marks of the statements you use, and bring their descriptions with them, so the reader can still reach the source.
                TEXT,
        ];
    }
}
