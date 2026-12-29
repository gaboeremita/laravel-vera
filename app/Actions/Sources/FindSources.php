<?php

namespace App\Actions\Sources;

use App\DTOs\Source;
use App\Models\Conversations\Conversation;
use App\Services\AgentLoop\Tools\Archives\SearchDocumentsTool;
use Illuminate\Support\Collection;

class FindSources
{
    /**
     * What the assistant and their subagents were given in this conversation under these ids.
     *
     * @param  list<string>  $ids
     * @return Collection<string, Source>
     */
    public function handle(Conversation $conversation, array $ids): Collection
    {
        return $conversation->toolCalls()
            ->flatMap(fn (array $toolCall): array => match (true) {
                isset($toolCall['result']['resultId']) => [Source::fromToolCall($toolCall)],
                $toolCall['name'] === SearchDocumentsTool::NAME => $this->fromEntries($toolCall['result']['entries'] ?? []),
                default => [],
            })
            ->concat($this->fromEntries($conversation->retrievedEntries()))
            ->filter(fn (Source $source): bool => in_array($source->id, $ids, true))
            ->unique('id')
            ->keyBy('id')
            ->collect();
    }

    /**
     * Searches from before entries had an id are left out.
     *
     * @param  list<array{id?: string, title: string, content: string, document: ?string}>  $entries
     * @return list<Source>
     */
    private function fromEntries(array $entries): array
    {
        return array_map(Source::fromEntry(...), array_values(array_filter($entries, fn (array $entry): bool => isset($entry['id']))));
    }
}
