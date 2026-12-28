<?php

namespace App\Actions\Archives;

use App\Models\Archives\ArchiveEntry;
use App\Models\Assistants\Assistant;
use App\Models\Conversations\Message;
use App\Models\Conversations\Subagent;
use Illuminate\Database\Eloquent\Collection;

class RetrieveForAnswer
{
    public function __construct(private readonly RetrieveArchiveEntries $retrieveArchiveEntries) {}

    /**
     * The entries that relate to the text. When the answer shows its sources, what
     * they say now is kept with the message or subagent it answers, because entries can change.
     *
     * @return Collection<int, ArchiveEntry>
     */
    public function handle(Assistant $assistant, string $text, Message|Subagent $answered, bool $showsSources): Collection
    {
        $entries = $this->retrieveArchiveEntries->handle($assistant, $text);

        if ($showsSources && $entries->isNotEmpty()) {
            $answered->update(['retrieved_entries' => $entries->load('document')->map(fn (ArchiveEntry $entry): array => $entry->citable())->all()]);
        }

        return $entries;
    }
}
