<?php

namespace App\Actions\Archives;

use App\Enums\DraftingStatus;
use App\Jobs\DraftDocumentEntries;
use App\Models\Archives\Document;
use Illuminate\Bus\Batch;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Throwable;

class StartDrafting
{
    public function __construct(
        private readonly SplitDocument $splitDocument,
        private readonly EndDrafting $endDrafting,
    ) {}

    /**
     * Queues the drafting of a document's entries, in place of the drafts it
     * has. If a part fails, the document is left without drafts.
     *
     * @throws ValidationException
     */
    public function handle(Document $document): void
    {
        if ($document->archive->drafting_model_id === null) {
            $this->refuse('Choose the model that drafts the entries of this archive first.');
        }

        $parts = $this->splitDocument->handle($document->content);
        if ($parts === []) {
            $this->refuse('This document is empty.');
        }

        $run = (string) Str::uuid();
        $this->claim($document, $run);

        $documentId = $document->id;
        try {
            Bus::batch(array_map(fn (string $text, int $part) => new DraftDocumentEntries($document, $run, $part, $text), $parts, array_keys($parts)))
                ->then(static fn (Batch $batch) => app(EndDrafting::class)->handle($documentId, $run, DraftingStatus::Drafted))
                ->catch(static fn (Batch $batch, Throwable $e) => app(EndDrafting::class)->handle($documentId, $run, DraftingStatus::Failed, $e->getMessage()))
                ->dispatch();
        } catch (Throwable $e) {
            $this->endDrafting->handle($documentId, $run, DraftingStatus::Failed, $e->getMessage());

            throw $e;
        }
    }

    private function claim(Document $document, string $run): void
    {
        DB::transaction(function () use ($document, $run): void {
            $claimed = Document::whereKey($document->id)
                ->where(fn ($query) => $query->whereNull('drafting_status')->orWhere('drafting_status', '!=', DraftingStatus::Drafting))
                ->update(['drafting_status' => DraftingStatus::Drafting, 'drafting_run' => $run, 'drafting_error' => null]);

            if ($claimed !== 1) {
                $this->refuse('The entries of this document are already being drafted.');
            }

            $document->drafts()->delete();
        });
    }

    private function refuse(string $reason): never
    {
        throw ValidationException::withMessages(['document' => $reason]);
    }
}
