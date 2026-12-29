<?php

namespace App\Actions\Archives;

use App\Enums\DraftingStatus;
use App\Models\Archives\Document;
use Illuminate\Support\Facades\DB;

class EndDrafting
{
    /**
     * Records how a run ended, unless the document has left that run. A failed
     * one keeps none of its drafts.
     */
    public function handle(int $documentId, string $run, DraftingStatus $status, ?string $error = null): void
    {
        DB::transaction(function () use ($documentId, $run, $status, $error): void {
            $document = Document::inRun($run)->lockForUpdate()->find($documentId);
            if ($document === null) {
                return;
            }

            if ($status === DraftingStatus::Failed) {
                $document->drafts()->delete();
            }

            $document->update(['drafting_status' => $status, 'drafting_error' => $error]);
        });
    }
}
