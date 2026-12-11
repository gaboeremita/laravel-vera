<?php

namespace App\Actions\Archives;

use App\Contracts\EmbeddingProvider;
use App\Models\Archives\ArchiveEntry;
use App\Models\Assistants\Assistant;
use Illuminate\Support\Collection;

class RetrieveArchiveEntries
{
    private const int RESULT_LIMIT = 5;

    public function __construct(private readonly EmbeddingProvider $embeddingProvider) {}

    /**
     * The entries of the assistant's archive closest in meaning to the text,
     * for their prompt; none when they have no archive.
     *
     * @return Collection<int, ArchiveEntry>
     */
    public function handle(Assistant $assistant, string $text): Collection
    {
        if ($assistant->archive === null) {
            return collect();
        }

        return $assistant->archive->entries()
            ->retrievable()
            ->similarTo($this->embeddingProvider->embed($text))
            ->limit(self::RESULT_LIMIT)
            ->get();
    }
}
