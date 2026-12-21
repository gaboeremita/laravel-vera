<?php

namespace App\DTOs;

class ModelRunResult
{
    /**
     * @param  ?array<int, array{name: string, arguments: array<string, mixed>, result: array<string, mixed>|null, error: string|null}>  $toolCalls  null when the model ran without tools
     * @param  array<int, array<string, mixed>>  $usage
     * @param  bool  $hasGivenUp  whether it stopped after too many failed tool calls in a row
     */
    public function __construct(
        public readonly string $content,
        public readonly ?array $toolCalls,
        public readonly ?string $thinking = null,
        public readonly array $usage = [],
        public readonly bool $hasGivenUp = false,
    ) {}
}
