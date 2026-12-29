<?php

namespace App\Jobs;

use App\Actions\Reports\BuildReportDocument;
use App\Actions\Reports\RenderReportPdf;
use App\Enums\ReportExportStatus;
use App\Models\Conversations\ReportExport;
use Illuminate\Contracts\Queue\ShouldBeUnique;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use RuntimeException;
use Throwable;

class GenerateReportPdf implements ShouldBeUnique, ShouldQueue
{
    use Queueable;

    public int $tries = 2;

    public int $timeout = 75;

    public int $backoff = 5;

    public int $uniqueFor = 600;

    public function __construct(public readonly int $exportId) {}

    public function uniqueId(): string
    {
        return (string) $this->exportId;
    }

    public function handle(BuildReportDocument $build, RenderReportPdf $render): void
    {
        $export = ReportExport::find($this->exportId);
        if ($export?->status !== ReportExportStatus::Queued) {
            return;
        }

        $pdf = $render->handle($build->handle($export));

        DB::transaction(function () use ($pdf): void {
            $export = ReportExport::query()->lockForUpdate()->find($this->exportId);
            if ($export?->status !== ReportExportStatus::Queued) {
                return;
            }

            if ($export->disk === 'public' || ! Storage::disk($export->disk)->put($export->path(), $pdf, 'private')) {
                throw new RuntimeException('Could not write the report PDF to private storage.');
            }

            $export->update(['status' => ReportExportStatus::Ready, 'size' => strlen($pdf)]);
        });
    }

    public function failed(Throwable $exception): void
    {
        report($exception);
        ReportExport::whereKey($this->exportId)->where('status', ReportExportStatus::Queued)->update(['status' => ReportExportStatus::Failed]);
    }
}
