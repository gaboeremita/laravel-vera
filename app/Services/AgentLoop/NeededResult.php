<?php

namespace App\Services\AgentLoop;

use App\Contracts\AgentTool;
use App\Contracts\EndsTurn;
use App\DTOs\ToolCallRequest;
use Illuminate\Support\Arr;

/**
 * The field in which the model says, on each tool call, whether it has to read
 * the result before it can finish its reply. It belongs to the loop, so the tools
 * and the saved calls don't have it. A tool that ends the turn itself isn't asked.
 */
final class NeededResult
{
    public const string FIELD = 'needsResult';

    /**
     * @return array<string, mixed>
     */
    public static function askedIn(AgentTool $tool): array
    {
        $schema = $tool->parameters();

        if ($tool instanceof EndsTurn) {
            return $schema;
        }

        return [
            ...$schema,
            'properties' => [
                ...(array) ($schema['properties'] ?? []),
                self::FIELD => ['type' => 'boolean', 'description' => 'Whether you have to read the result of this call before you can finish your reply.'],
            ],
            'required' => [...($schema['required'] ?? []), self::FIELD],
        ];
    }

    /**
     * Whether the model needs one of the results, which it does unless it says otherwise.
     *
     * @param  ToolCallRequest[]  $toolCalls  the calls of one answer
     */
    public static function isAmong(array $toolCalls): bool
    {
        return array_any($toolCalls, fn (ToolCallRequest $call): bool => filter_var($call->arguments[self::FIELD] ?? true, FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE) !== false);
    }

    public static function removedFrom(ToolCallRequest $toolCall): ToolCallRequest
    {
        return new ToolCallRequest($toolCall->id, $toolCall->name, Arr::except($toolCall->arguments, self::FIELD));
    }
}
