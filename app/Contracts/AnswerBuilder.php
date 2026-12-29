<?php

namespace App\Contracts;

/**
 * Puts a streamed answer together, in the format its provider uses for one that comes whole.
 */
interface AnswerBuilder
{
    /**
     * @param  array<string, mixed>  $event
     */
    public function add(array $event): void;

    /**
     * Whether the provider said that the answer ends here.
     */
    public function isComplete(): bool;

    /**
     * @return array<string, mixed>
     */
    public function answer(): array;
}
