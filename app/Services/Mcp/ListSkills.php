<?php

namespace App\Services\Mcp;

use Illuminate\Support\Collection;
use Laravel\Mcp\Client\Contracts\Method;
use Laravel\Mcp\Client\Methods\Concerns\PaginatesList;

/**
 * Asks a server for its skills, each as the server describes it: its `uri`,
 * its `frontmatter` with a name and a description, and its files in `resources`.
 *
 * @implements Method<Collection<int, array<string, mixed>>>
 */
class ListSkills implements Method
{
    use PaginatesList;

    final public function __construct(?string $cursor = null)
    {
        $this->cursor = $cursor;
    }

    protected function listType(): string
    {
        return 'skills';
    }

    protected function nextPage(?string $cursor): static
    {
        return new static($cursor);
    }

    /**
     * @param  array<int, array<string, mixed>>  $payloads
     * @return Collection<int, array<string, mixed>>
     */
    protected function hydrate(array $payloads): Collection
    {
        return collect($payloads);
    }
}
