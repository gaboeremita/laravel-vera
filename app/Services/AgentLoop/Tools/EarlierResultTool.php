<?php

namespace App\Services\AgentLoop\Tools;

use App\Contracts\AgentTool;
use App\Models\Conversations\Conversation;
use RuntimeException;

/**
 * Gives a program a result the assistant already has, so its figures are never copied by hand.
 */
class EarlierResultTool implements AgentTool
{
    public const string NAME = 'earlier_result';

    public function __construct(private readonly Conversation $conversation) {}

    public function name(): string
    {
        return self::NAME;
    }

    public function description(): string
    {
        return 'Returns the table of an earlier tool result.';
    }

    public function parameters(): array
    {
        return [
            'type' => 'object',
            'properties' => ['result_id' => ['type' => 'string', 'description' => 'The resultId of the result.']],
            'required' => ['result_id'],
        ];
    }

    /**
     * @return array{result: string}
     */
    public function handle(array $arguments): array
    {
        $resultId = $arguments['result_id'] ?? throw new RuntimeException('Missing required "result_id" argument.');

        return ['result' => $this->conversation->toolCallReturning($resultId)['result']['result']
            ?? throw new RuntimeException("No result has the resultId \"{$resultId}\", or it only printed text.")];
    }

    public function timeoutSeconds(): int
    {
        return config('agent.tool_timeout');
    }

    public function retryAttempts(): int
    {
        return 1;
    }
}
