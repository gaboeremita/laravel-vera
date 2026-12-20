<?php

namespace App\Actions\Archives;

use App\Jobs\EmbedArchiveEntry;
use App\Models\Archives\Archive;
use App\Models\Archives\ArchiveEntry;
use App\Models\Archives\Tag;
use Illuminate\Support\Arr;

class SaveEntry
{
    /**
     * Saves an entry of an archive, new unless the data has its id.
     *
     * @param  array<string, mixed>  $entryData
     */
    public function handle(Archive $archive, array $entryData): ArchiveEntry
    {
        $entry = $archive->entries()->updateOrCreate(['id' => $entryData['id'] ?? null], [
            'title' => $entryData['title'],
            'content' => $entryData['content'],
            'keywords' => $entryData['keywords'] ?? [],
            ...Arr::only($entryData, ['document_id', 'excerpt']),
        ]);
        $entry->tags()->sync(array_map(
            fn (string $name) => Tag::firstOrCreate(['name' => $name, 'user_id' => $archive->user_id])->id,
            $entryData['tags'] ?? [],
        ));

        if ($entry->wasRecentlyCreated || $entry->wasChanged('content')) {
            EmbedArchiveEntry::dispatch($entry)->afterCommit();
        }

        return $entry;
    }
}
