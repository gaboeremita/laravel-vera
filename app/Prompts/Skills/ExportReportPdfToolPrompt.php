<?php

namespace App\Prompts\Skills;

use App\Prompts\Prompt;

/**
 * Tells an assistant when to export a report to PDF, and how much work a new
 * one takes.
 */
class ExportReportPdfToolPrompt extends Prompt
{
    public const string TITLE = 'A distinctive part of the saved report title, for mode title.';

    protected function parts(): array
    {
        return [
            <<<'TEXT'
                Use when the user asks for a PDF. For something you have yet to write, call this first with mode new, then hand it in with deliver_report. For a saved report, use latest when the user means the latest finished report, or title for a report named by the user. If the report cannot be identified, ask which one they mean. When the user clarifies a request that included a PDF, request the export as part of the clarified turn.
                A PDF is only the format, so the work stays the size of the request. Unless the user asks for a full report, get the figures, period and groups they named with a few queries of your own, and hand in a short report with a title, a brief summary and the tables or charts that show them. The user is waiting to download it.
                TEXT,
        ];
    }
}
