<?php

namespace App\DTOs;

use Illuminate\Support\Str;

class ToolCallRequest
{
    /**
     * Mistral accepts only tool call ids of nine letters and digits.
     */
    private const int ID_LENGTH = 9;

    /**
     * @param  array<string, mixed>  $arguments
     */
    public function __construct(
        public readonly string $id,
        public readonly string $name,
        public readonly array $arguments,
    ) {}

    /**
     * A call the app makes itself, in place of one the model chooses.
     *
     * @param  array<string, mixed>  $arguments
     */
    public static function fromApp(string $name, array $arguments): self
    {
        return new self(Str::random(self::ID_LENGTH), $name, $arguments);
    }
}
