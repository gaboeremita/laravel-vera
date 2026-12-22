<?php

namespace App\Prompts\Skills;

use App\Prompts\Prompt;

/**
 * Tells an assistant how to hand in a report, and what to correct in one that
 * isn't ready.
 */
class DeliverReportToolPrompt extends Prompt
{
    public const string REPORT = 'The complete report in Markdown, from its title to its sources, with each part in the shape and length that your skill gives it, and the line of each chart in its place. When your instructions ask for an emotion tag, it goes before the title.';

    public const string TITLE_FIRST = 'Start the report with its title, on a line that begins with "# ".';

    public const string LONG_PERCENTAGES = 'Round these percentages to two decimals at most: %s.';

    public const string MISSING_CHARTS = 'Place these charts, which you drew for this report, next to the text about them: %s.';

    public const string REPEATED_CHARTS = 'Place each of these charts only once: %s.';

    public const string UNKNOWN_CHARTS = 'Take out these charts, which were not drawn in this reply, or draw them again: %s.';

    protected function parts(): array
    {
        return [
            <<<'TEXT'
                Gives the user a finished report. Use it to hand in every full report you write, once its figures are checked and its charts are drawn. Give short answers directly instead.
                The report becomes your whole reply: the user reads only its text, and your turn ends. When something in its form needs a correction, you get told what, and hand it in again.
                TEXT,
        ];
    }
}
