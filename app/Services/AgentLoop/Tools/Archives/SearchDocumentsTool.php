<?php

namespace App\Services\AgentLoop\Tools\Archives;

use App\Actions\Archives\SearchArchiveEntries;
use App\Contracts\AgentTool;
use App\Models\Archives\Archive;
use App\Models\Archives\ArchiveEntry;
use App\Prompts\Archives\SearchDocumentsToolPrompt;
use RuntimeException;

/**
 * Lets an assistant look up entries of their archive, by words and by meaning.
 */
class SearchDocumentsTool implements AgentTool
{
    public const string NAME = 'search_documents';

    public function __construct(
        private readonly SearchArchiveEntries $searchArchiveEntries,
        private readonly Archive $archive,
    ) {}

    public function name(): string
    {
        return self::NAME;
    }

    public function description(): string
    {
        return (new SearchDocumentsToolPrompt)->text();
    }

    public function parameters(): array
    {
        return [
            'type' => 'object',
            'properties' => [
                'query' => ['type' => 'string', 'description' => SearchDocumentsToolPrompt::QUERY],
            ],
            'required' => ['query'],
        ];
    }

    /**
     * @return array{entries: list<array{title: string, content: string, document: ?string}>}
     */
    public function handle(array $arguments): array
    {
        $query = is_string($arguments['query'] ?? null) ? trim($arguments['query']) : '';
        if ($query === '') {
            throw new RuntimeException('Give the subject to look up in "query".');
        }

        $ids = array_column($this->searchArchiveEntries->handle($this->archive->id, $query), 'id');
        $entries = $this->archive->entries()->retrievable()->with('document')->findMany($ids)
            ->sortBy(fn (ArchiveEntry $entry): int => array_search($entry->id, $ids, true))
            ->take($this->archive->retrieval_limit);

        return ['entries' => $entries->map(fn (ArchiveEntry $entry): array => [
            'title' => $entry->title,
            'content' => $entry->content,
            'document' => $entry->document?->name,
        ])->values()->all()];
    }

    public function timeoutSeconds(): int
    {
        return config('agent.tool_timeout');
    }

    public function retryAttempts(): int
    {
        return config('agent.tool_retry_attempts');
    }
}
