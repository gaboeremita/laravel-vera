<?php

namespace App\Services\AgentLoop\Tools;

use App\Contracts\GivenByProvider;
use App\Models\Conversations\Conversation;
use Illuminate\Support\Arr;
use RuntimeException;

/**
 * Gives the assistant an old result again that the history leaves out.
 */
class OpenResultTool implements GivenByProvider
{
    public const string NAME = 'open_result';

    public function __construct(private readonly Conversation $conversation) {}

    public function name(): string
    {
        return self::NAME;
    }

    public function description(): string
    {
        return 'Opens an earlier tool result that is left out of the conversation, so you can read it again as it was. It asks the source for nothing new: for current data, call the tool that gave the result.';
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
     * An approval stays with the call that asked for it.
     *
     * @return array<string, mixed>
     */
    public function handle(array $arguments): array
    {
        $resultId = $arguments['result_id'] ?? throw new RuntimeException('Missing required "result_id" argument.');
        $toolCall = $this->conversation->toolCallReturning($resultId) ?? throw new RuntimeException("No result has the resultId \"{$resultId}\".");

        return Arr::except($toolCall['result'], ['mcpAction', 'dataTrail']);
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
