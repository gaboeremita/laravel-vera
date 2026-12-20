<?php

namespace App\Services\AgentLoop\Tools\Archives;

use App\Contracts\AgentTool;
use App\Prompts\Archives\DraftEntriesToolPrompt;
use Illuminate\Support\Arr;
use RuntimeException;

/**
 * The entries written from a part of a document. Its call is read directly from the model's reply.
 */
class DraftEntriesTool implements AgentTool
{
    private const array REQUIRED = ['title', 'content', 'excerpt'];

    public function name(): string
    {
        return 'draft_entries';
    }

    public function description(): string
    {
        return (new DraftEntriesToolPrompt)->text();
    }

    public function parameters(): array
    {
        $texts = fn (string $description) => ['type' => 'array', 'items' => ['type' => 'string'], 'description' => $description];

        return [
            'type' => 'object',
            'properties' => [
                'entries' => [
                    'type' => 'array',
                    'description' => DraftEntriesToolPrompt::ENTRIES,
                    'items' => [
                        'type' => 'object',
                        'properties' => [
                            'title' => ['type' => 'string', 'description' => DraftEntriesToolPrompt::TITLE],
                            'content' => ['type' => 'string', 'description' => DraftEntriesToolPrompt::CONTENT],
                            'keywords' => $texts(DraftEntriesToolPrompt::KEYWORDS),
                            'tags' => $texts(DraftEntriesToolPrompt::TAGS),
                            'excerpt' => ['type' => 'string', 'description' => DraftEntriesToolPrompt::EXCERPT],
                        ],
                        'required' => ['title', 'content', 'keywords', 'tags', 'excerpt'],
                    ],
                ],
            ],
            'required' => ['entries'],
        ];
    }

    /**
     * @return list<array{title: string, content: string, keywords: list<string>, tags: list<string>, excerpt: string}>
     */
    public function handle(array $arguments): array
    {
        if (! is_array($arguments['entries'] ?? null)) {
            throw new RuntimeException('The model gave its entries in a form that can\'t be read.');
        }

        return array_map($this->entry(...), array_values($arguments['entries']));
    }

    public function timeoutSeconds(): int
    {
        return config('agent.tool_timeout');
    }

    public function retryAttempts(): int
    {
        return 1;
    }

    /**
     * @return array{title: string, content: string, keywords: list<string>, tags: list<string>, excerpt: string}
     */
    private function entry(mixed $entry): array
    {
        $texts = array_map(fn (string $field) => is_array($entry) && is_string($entry[$field] ?? null) ? trim($entry[$field]) : '', array_combine(self::REQUIRED, self::REQUIRED));
        if (in_array('', $texts, true)) {
            throw new RuntimeException('The model gave an entry without its '.array_search('', $texts, true).'.');
        }

        return [...$texts, 'keywords' => $this->words($entry['keywords'] ?? []), 'tags' => $this->words($entry['tags'] ?? [])];
    }

    /**
     * @return list<string>
     */
    private function words(mixed $words): array
    {
        return collect(Arr::wrap($words))->filter(fn ($word) => is_string($word) && filled($word))->map(trim(...))->unique()->values()->all();
    }
}
