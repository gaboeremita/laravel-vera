<?php

namespace App\Contracts;

/**
 * What an agent loop runs for, such as a conversation, which keeps the tools it calls.
 */
interface RecordsAgentRun
{
    /**
     * The value sent to model providers so every request of the run shares one provider-side cache.
     */
    public function providerSessionKey(): string;

    /**
     * Called before each tool call. What it throws ends the run.
     */
    public function beginToolCall(string $toolName): void;

    /**
     * @param  array{id: string, name: string, arguments: array<string, mixed>, result: array<string, mixed>|null, error: string|null}  $toolCall
     */
    public function recordToolCall(array $toolCall): void;

    public function endAgentRun(): void;
}
