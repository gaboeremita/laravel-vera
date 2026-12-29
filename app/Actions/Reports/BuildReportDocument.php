<?php

namespace App\Actions\Reports;

use App\Enums\BrandLogo;
use App\Models\Conversations\ReportExport;
use Illuminate\Support\Facades\Storage;
use RuntimeException;

class BuildReportDocument
{
    public function handle(ReportExport $export): array
    {
        $report = $export->reportMessage;
        $assistantUser = $report?->conversation->assistantUser();
        if ($assistantUser === null) {
            throw new RuntimeException('The assistant or report is no longer available.');
        }

        $settings = $assistantUser->settings;
        $brand = $settings?->data['branding'] ?? [];
        $logo = $settings?->brandLogos()->get()->keyBy('role');
        $lightLogo = $logo?->get(BrandLogo::Logo->value) ?? $logo?->get(BrandLogo::Wordmark->value) ?? $logo?->get(BrandLogo::Icon->value);
        $image = $lightLogo ?? $logo?->get(BrandLogo::LogoDark->value) ?? $logo?->get(BrandLogo::WordmarkDark->value) ?? $logo?->get(BrandLogo::IconDark->value);
        $dataUri = null;
        if ($image !== null) {
            $bytes = Storage::disk($image->disk)->get($image->path);
            if ($bytes === null || $bytes === '') {
                throw new RuntimeException('The configured report logo could not be read.');
            }
            $dataUri = "data:{$image->mime_type};base64,".base64_encode($bytes);
        }

        $markdown = preg_replace('/\A(?:\[(?!chart:)[a-z_]+:[^\]\r\n]*\]\s*)+(?=# )/i', '', trim($report->content));
        $charts = collect($report->tool_calls)->pluck('result.chart')->filter()->unique('id')->values()->all();

        return [
            'title' => $export->title,
            'markdown' => $markdown,
            'charts' => $charts,
            'preparedFor' => $assistantUser->user->name,
            'writtenAt' => $report->created_at->toJSON(),
            'brand' => [
                'name' => $brand['name'] ?? $assistantUser->assistant->name,
                'logo' => $dataUri,
                'logoIncludesName' => $image !== null && ! in_array($image->role, [BrandLogo::Icon->value, BrandLogo::IconDark->value], true),
                'darkLogo' => $image !== null && $lightLogo === null,
                'mainColor' => $brand['mainColor'] ?? null,
                'secondColor' => $brand['secondColor'] ?? null,
                'thirdColor' => $brand['thirdColor'] ?? null,
            ],
        ];
    }
}
