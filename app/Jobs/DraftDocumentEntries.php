<?php

namespace App\Jobs;

use App\Actions\Archives\DraftEntries;
use App\Models\Archives\Document;
use Illuminate\Bus\Batchable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Drafts the entries of one part of a document. It runs once, since every try is paid for.
 */
class DraftDocumentEntries implements ShouldQueue
{
    use Batchable, Queueable;

    public int $tries = 1;

    public int $timeout = 180;

    public bool $failOnTimeout = true;

    public function __construct(
        public Document $document,
        public string $run,
        public int $part,
        public string $text,
    ) {}

    public function handle(DraftEntries $draftEntries): void
    {
        $draftEntries->handle($this->document, $this->run, $this->part, $this->text);
    }

    public function failed(Throwable $exception): void
    {
        Log::error('Failed to draft the entries of a document', [
            'document_id' => $this->document->id,
            'part' => $this->part,
            'error' => $exception->getMessage(),
        ]);
    }
}
