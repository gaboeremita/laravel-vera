<?php

namespace App\Actions\Reports;

use App\Enums\ReportExportStatus;
use App\Jobs\GenerateReportPdf;
use App\Models\Conversations\Conversation;
use App\Models\Conversations\Message;
use App\Models\Conversations\ReportExport;
use App\Services\AgentLoop\Tools\ExportReportPdfTool;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use RuntimeException;

class RequestReportExport
{
    public function find(Conversation $conversation, ?string $title = null): Message
    {
        $reports = $conversation->messages()->deliveredReports()->latest('id');

        if ($title === null) {
            return $reports->first() ?? throw new RuntimeException('There is no finished report in this conversation yet.');
        }

        $match = null;
        foreach ($reports->cursor() as $report) {
            if (! Str::contains($this->title($report), $title, ignoreCase: true)) {
                continue;
            }

            if ($match !== null) {
                throw new RuntimeException('More than one report matches that title. Ask which report to export.');
            }

            $match = $report;
        }

        return $match ?? throw new RuntimeException('No finished report matches that title in this conversation.');
    }

    public function request(Message $question): ReportExport
    {
        return $question->conversation->reportExports()->firstOrCreate(
            ['request_message_id' => $question->id],
            ['status' => ReportExportStatus::WaitingForReport, 'disk' => config('reports.disk')],
        );
    }

    public function complete(Message $question, Message $reply): ?ReportExport
    {
        $export = $reply->isDeliveredReport() ? $this->forReport($reply, $question) : null;
        if ($export !== null) {
            return $export;
        }

        $exportId = collect($reply->tool_calls)->last(
            fn (array $call): bool => $call['name'] === ExportReportPdfTool::NAME && isset($call['result']['reportMessageId'])
        )['result']['id'] ?? null;

        return $exportId === null
            ? $question->reportExport()->first()
            : $reply->conversation->reportExports()->find($exportId);
    }

    /** @return ($question is null ? ReportExport : ReportExport|null) */
    public function forReport(Message $report, ?Message $question = null): ?ReportExport
    {
        if (! $report->isDeliveredReport() || ($question !== null && $question->conversation_id !== $report->conversation_id)) {
            throw new RuntimeException('Only a completed report in this conversation can be exported.');
        }

        [$export, $enqueue] = DB::transaction(function () use ($report, $question): array {
            $locked = Message::query()->lockForUpdate()->findOrFail($report->id);
            $existing = $locked->reportPdf()->first();
            if ($existing !== null) {
                return [$existing, false];
            }

            $requested = $question?->reportExport()
                ->where('status', ReportExportStatus::WaitingForReport)
                ->lockForUpdate()->first();

            if ($question !== null && $requested === null) {
                return [null, false];
            }

            $export = $requested ?? $locked->conversation->reportExports()->make(['disk' => config('reports.disk')]);
            $export->fill([
                'report_message_id' => $locked->id,
                'title' => $this->title($locked),
                'status' => ReportExportStatus::Queued,
            ])->save();

            return [$export, true];
        });

        if ($enqueue) {
            $this->dispatch($export);
        }

        return $export;
    }

    public function retry(ReportExport $export): void
    {
        if ($export->newQuery()->whereKey($export->id)->where('status', ReportExportStatus::Failed)->update(['status' => ReportExportStatus::Queued]) === 1) {
            $export->refresh();
            $this->dispatch($export);
        }
    }

    private function dispatch(ReportExport $export): void
    {
        try {
            GenerateReportPdf::dispatch($export->id)->afterCommit();
        } catch (\Throwable $e) {
            report($e);
            $export->update(['status' => ReportExportStatus::Failed]);
        }
    }

    private function title(Message $report): string
    {
        return trim(Str::match('/^# (.+)$/m', $report->content)) ?: 'Report';
    }
}
