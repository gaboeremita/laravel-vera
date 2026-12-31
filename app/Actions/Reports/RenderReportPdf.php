<?php

namespace App\Actions\Reports;

use Illuminate\Support\Facades\Process;
use RuntimeException;

class RenderReportPdf
{
    public function handle(array $document): string
    {
        $pdf = Process::path(base_path())
            ->timeout(65)
            ->env(['REPORT_PDF_CHROME_BINARY' => config('reports.chrome') ?? ''])
            ->input(json_encode($document, JSON_THROW_ON_ERROR))
            ->run([config('reports.node'), resource_path('js/reports/render-pdf.mts')])
            ->throw()
            ->output();

        if (! str_starts_with($pdf, '%PDF-')) {
            throw new RuntimeException('The renderer did not return a PDF.');
        }

        return $pdf;
    }
}
