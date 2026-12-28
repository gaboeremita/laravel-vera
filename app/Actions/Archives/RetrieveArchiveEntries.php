<?php

namespace App\Actions\Archives;

use App\Contracts\EmbeddingProvider;
use App\Models\Archives\ArchiveEntry;
use App\Models\Assistants\Assistant;
use Illuminate\Database\Eloquent\Collection;

class RetrieveArchiveEntries
{
    public function __construct(private readonly EmbeddingProvider $embeddingProvider) {}

    /**
     * The entries of the assistant's archive closest in meaning to the text,
     * for their prompt, up to the archive's limit; none when they have no archive.
     *
     * @return Collection<int, ArchiveEntry>
     */
    public function handle(Assistant $assistant, string $text): Collection
    {
        if ($assistant->archive === null) {
            return new Collection;
        }

        return $assistant->archive->entries()
            ->retrievable()
            ->similarTo($this->embeddingProvider->embed($text))
            ->limit($assistant->archive->retrieval_limit)
            ->get();
    }
}
