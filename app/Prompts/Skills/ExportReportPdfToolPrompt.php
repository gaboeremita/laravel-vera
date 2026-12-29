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
                Register an export when the user explicitly asks for a PDF or the skill you are using for this request includes a PDF delivery step. Interpret negations, quoted examples, and questions about PDFs in context. A request for a report by itself asks for a report in chat. The /export-pdf command registers its own export.
                To export the current response, call this tool with mode new before handing in the finished response with deliver_report. Give the response a title and the level of detail the user asked for. For a saved report, use latest when the user means the latest finished report, or title for a report named by the user. Ask which report they mean when the target is unclear. A clear request is sufficient to start the export.
                After a clarification or step limit, when you are ready to deliver the same report requested as a PDF in an earlier turn, call this tool again with mode new before deliver_report. An earlier /export-pdf command or a waiting_for_report tool result registers the export for that earlier message. Apply this instruction only to the report you are resuming.
                TEXT,
        ];
    }
}
