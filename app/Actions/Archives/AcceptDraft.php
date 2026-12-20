<?php

namespace App\Actions\Archives;

use App\Models\Archives\Archive;
use App\Models\Archives\ArchiveEntry;
use App\Models\Archives\Draft;
use Illuminate\Support\Facades\DB;

class AcceptDraft
{
    public function __construct(private readonly SaveEntry $saveEntry) {}

    /**
     * Turns a draft into an entry of its archive, new or in place of an existing one.
     *
     * @param  array<string, mixed>  $entryData  the draft as the user left it
     */
    public function handle(Archive $archive, Draft $draft, array $entryData, ?ArchiveEntry $replaced): ArchiveEntry
    {
        return DB::transaction(function () use ($archive, $draft, $entryData, $replaced): ArchiveEntry {
            $draft = Draft::lockForUpdate()->findOrFail($draft->id);
            $entry = $this->saveEntry->handle($archive, [
                ...$entryData,
                'id' => $replaced?->id,
                'document_id' => $draft->document_id,
                'excerpt' => $draft->excerpt,
            ]);
            $draft->delete();

            return $entry;
        });
    }
}
