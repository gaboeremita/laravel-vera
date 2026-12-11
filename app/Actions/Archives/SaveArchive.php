<?php

namespace App\Actions\Archives;

use App\Jobs\EmbedArchiveEntry;
use App\Models\Archives\Archive;
use App\Models\Archives\Tag;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;

class SaveArchive
{
    /**
     * Saves an archive with exactly the given entries: entries it had that
     * are not among them are deleted.
     *
     * @param  array<string, mixed>  $validated  from SaveArchiveRequest
     */
    public function handle(Archive $archive, array $validated): Archive
    {
        return DB::transaction(function () use ($archive, $validated): Archive {
            $archive->fill(Arr::only($validated, ['name', 'description']))->save();
            $archive->entries()->whereNotIn('id', array_filter(array_column($validated['entries'], 'id')))->delete();

            foreach ($validated['entries'] as $entryData) {
                $this->saveEntry($archive, $entryData);
            }

            return $archive->fresh(['entries.tags']);
        });
    }

    /**
     * @param  array<string, mixed>  $entryData
     */
    private function saveEntry(Archive $archive, array $entryData): void
    {
        $entry = $archive->entries()->updateOrCreate(['id' => $entryData['id'] ?? null], [
            'title' => $entryData['title'],
            'content' => $entryData['content'],
            'keywords' => $entryData['keywords'] ?? [],
        ]);
        $entry->tags()->sync(array_map(
            fn (string $name) => Tag::firstOrCreate(['name' => $name, 'user_id' => $archive->user_id])->id,
            $entryData['tags'] ?? [],
        ));

        if ($entry->wasRecentlyCreated || $entry->wasChanged('content')) {
            EmbedArchiveEntry::dispatch($entry)->afterCommit();
        }
    }
}
