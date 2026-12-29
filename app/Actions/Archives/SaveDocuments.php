<?php

namespace App\Actions\Archives;

use App\Models\Archives\Archive;
use Illuminate\Support\Facades\DB;

class SaveDocuments
{
    /**
     * Adds documents to an archive, in place of the ones with the same names
     * or of every one it had. A document whose text changes loses the drafts
     * written from the old one.
     *
     * @param  array<string, string>  $contents  by name
     */
    public function handle(Archive $archive, array $contents, bool $replacesAll): void
    {
        DB::transaction(function () use ($archive, $contents, $replacesAll): void {
            if ($replacesAll) {
                $archive->documents()->whereNotIn('name', array_keys($contents))->delete();
            }

            foreach ($contents as $name => $content) {
                $document = $archive->documents()->updateOrCreate(['name' => $name], ['content' => $content]);
                if ($document->wasChanged('content')) {
                    $document->drafts()->delete();
                    $document->update(['drafting_status' => null, 'drafting_run' => null, 'drafting_error' => null]);
                }
            }
        });
    }
}
