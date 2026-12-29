<?php

namespace App\DTOs;

use App\Enums\RunLimit;

class ModelRunResult
{
    /**
     * @param  ?array<int, array{name: string, arguments: array<string, mixed>, result: array<string, mixed>|null, error: string|null}>  $toolCalls  null when the model ran without tools
     * @param  array<int, array<string, mixed>>  $usage
     * @param  ?RunLimit  $limitReached  what it ran out of, or null when it finished
     * @param  array<int, array<string, mixed>>  $messages  what it can go on from, when it reached a limit
     */
    public function __construct(
        public readonly string $content,
        public readonly ?array $toolCalls,
        public readonly ?string $thinking = null,
        public readonly array $usage = [],
        public readonly ?RunLimit $limitReached = null,
        public readonly array $messages = [],
    ) {}
}
