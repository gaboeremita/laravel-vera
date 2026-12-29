<?php

namespace App\Services\AgentLoop\Tools;

use App\Actions\Reports\RequestReportExport;
use App\Contracts\GivenByProvider;
use App\Models\Conversations\Message;
use App\Prompts\Skills\ExportReportPdfToolPrompt;
use RuntimeException;

class ExportReportPdfTool implements GivenByProvider
{
    public const string NAME = 'export_report_pdf';

    public function __construct(
        private readonly RequestReportExport $exports,
        private readonly Message $question,
    ) {}

    public function name(): string
    {
        return self::NAME;
    }

    public function description(): string
    {
        return (new ExportReportPdfToolPrompt)->text();
    }

    public function parameters(): array
    {
        return [
            'type' => 'object',
            'properties' => [
                'mode' => ['type' => 'string', 'enum' => ['new', 'latest', 'title']],
                'title' => ['type' => 'string', 'description' => ExportReportPdfToolPrompt::TITLE],
            ],
            'required' => ['mode'],
        ];
    }

    public function handle(array $arguments): array
    {
        $title = $arguments['title'] ?? null;
        $report = match ($arguments['mode'] ?? null) {
            'new' => null,
            'latest' => $this->exports->find($this->question->conversation),
            'title' => is_string($title) && trim($title) !== ''
                ? $this->exports->find($this->question->conversation, trim($title))
                : throw new RuntimeException('Supply the title of the finished report.'),
            default => throw new RuntimeException('Choose new, latest, or title.'),
        };

        $export = $report === null ? $this->exports->request($this->question) : $this->exports->forReport($report);

        return $export->payload();
    }

    public function timeoutSeconds(): int
    {
        return config('agent.tool_timeout');
    }

    public function retryAttempts(): int
    {
        return 1;
    }
}
