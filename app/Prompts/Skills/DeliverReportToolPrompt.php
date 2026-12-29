<?php

namespace App\Prompts\Skills;

use App\Prompts\Prompt;

/**
 * Tells an assistant how to hand in a report, and what to correct in one that
 * isn't ready.
 */
class DeliverReportToolPrompt extends Prompt
{
    public const string REPORT = 'The complete report in Markdown, from its title to its sources, with what the user asked for, or each part your skill asks for when you opened one, and the line of each chart you chose in its place. When your instructions ask for an emotion or pose tag, it goes before the title.';

    public const string TITLE_FIRST = 'Start the report with its title, on a line that begins with "# ".';

    public const string LONG_PERCENTAGES = 'Round these percentages to two decimals at most: %s.';

    public const string REPEATED_CHARTS = 'Place each of these charts only once: %s.';

    public const string UNKNOWN_CHARTS = 'Take out these charts, which were not drawn in this reply, or draw them again: %s.';

    public const string UNDESCRIBED_SOURCES = 'Describe each of these sources after the text, in a paragraph that starts with its mark and a colon: %s.';

    public const string UNMARKED_SOURCES = 'Mark the statement that each of these sources supports, or take out its description: %s.';

    public const string UNKNOWN_SOURCES = 'Nothing in this conversation has these ids. Cite each statement with the id of the result or document entry it comes from: %s.';

    protected function parts(): array
    {
        return [
            <<<'TEXT'
                Gives the user a finished report. Use it to hand in every report you write, once its figures are checked and its charts are drawn. A report is as long as the request needs: unless the user asked for a full one, it has a title, a brief summary, and the tables or charts with the figures, period and groups they named. The report shows only the charts it places, so place the final version of each one that belongs in it. Give short answers directly instead.
                The report becomes your whole reply: the user reads only its text, and your turn ends. When something in its form needs a correction, you get told what, and hand it in again.
                When a PDF export is registered, hand in the finished response with this tool. Keep the content and depth focused on the request. The PDF uses this same reply.
                TEXT,
        ];
    }
}
