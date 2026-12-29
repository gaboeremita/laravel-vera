<?php

namespace App\Actions\Archives;

use App\Models\Archives\Archive;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;

class SaveArchive
{
    public function __construct(private readonly SaveEntry $saveEntry) {}

    /**
     * Saves an archive with the given entries and deletes the ones the user
     * removed. Any other entry it has stays, such as one accepted from a
     * document while the archive was open elsewhere.
     *
     * @param  array<string, mixed>  $validated  from SaveArchiveRequest
     */
    public function handle(Archive $archive, array $validated): Archive
    {
        return DB::transaction(function () use ($archive, $validated): Archive {
            $archive->fill([
                ...Arr::only($validated, ['name', 'description']),
                ...(isset($validated['retrievalLimit']) ? ['retrieval_limit' => $validated['retrievalLimit']] : []),
            ])->save();
            $archive->entries()->whereKey($validated['removedEntryIds'] ?? [])->delete();

            foreach ($validated['entries'] as $entryData) {
                $this->saveEntry->handle($archive, $entryData);
            }

            return $archive->fresh(['entries.tags']);
        });
    }
}
