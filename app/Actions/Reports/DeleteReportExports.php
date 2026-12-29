<?php

namespace App\Actions\Reports;

use App\Models\Conversations\ReportExport;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use RuntimeException;

class DeleteReportExports
{
    public function duringConversationDeletion(Builder $conversations): void
    {
        $exports = DB::transaction(function () use ($conversations) {
            $exports = ReportExport::whereIn('conversation_id', (clone $conversations)->select('id'))->lockForUpdate()->get();
            $conversations->delete();

            return $exports;
        });

        DB::afterCommit(function () use ($exports): void {
            foreach ($exports as $export) {
                if (! Storage::disk($export->disk)->delete($export->path())) {
                    report(new RuntimeException("Could not remove the file for report export {$export->id}."));
                }
            }
        });
    }
}
