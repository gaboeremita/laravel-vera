<?php

namespace App\DTOs;

/**
 * Something an assistant was given while they answered, as they read it then.
 */
final readonly class Source
{
    /**
     * @param  string  $name  the tool that returned it, or the title of the archive entry
     * @param  array<string, mixed>  $request  what the tool was asked for
     * @param  list<string>  $contents  what came back
     * @param  ?string  $document  the name of the document an entry comes from
     */
    private function __construct(
        public string $id,
        public string $name,
        public array $request,
        public array $contents,
        public ?string $document = null,
    ) {}

    /**
     * @param  array{name: string, arguments: array<string, mixed>, result: array{resultId: string, result?: string, printed?: string}}  $toolCall
     */
    public static function fromToolCall(array $toolCall): self
    {
        ['resultId' => $id] = $result = $toolCall['result'];

        return new self($id, $toolCall['name'], $toolCall['arguments'], array_values(array_filter([$result['result'] ?? null, $result['printed'] ?? null], filled(...))));
    }

    /**
     * @param  array{id: string, title: string, content: string, document: ?string}  $entry  as ArchiveEntry::citable() gives it
     */
    public static function fromEntry(array $entry): self
    {
        return new self($entry['id'], $entry['title'], [], [$entry['content']], $entry['document']);
    }
}
