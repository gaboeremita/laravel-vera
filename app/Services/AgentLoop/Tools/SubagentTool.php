<?php

namespace App\Services\AgentLoop\Tools;

use App\Contracts\AgentTool;
use App\Contracts\EndsTurn;
use Illuminate\Support\Facades\Validator;
use RuntimeException;

/**
 * A tool that hands work to subagents. The turn ends with its message, and the
 * assistant continues when they finish.
 */
abstract class SubagentTool implements AgentTool, EndsTurn
{
    private ?string $closingReply = null;

    /**
     * The rules of the arguments besides `message`.
     *
     * @return array<string, array<int, mixed>>
     */
    abstract protected function rules(): array;

    /**
     * @param  array<string, mixed>  $arguments
     * @return string the run of the subagents started
     */
    abstract protected function start(array $arguments): string;

    /**
     * @return array{status: string, subagentRun: string}
     */
    public function handle(array $arguments): array
    {
        if ($this->closingReply !== null) {
            throw new RuntimeException('You already started them this turn. You continue when they finish.');
        }

        $validator = Validator::make($arguments, ['message' => ['required', 'string'], ...$this->rules()]);
        if ($validator->fails()) {
            throw new RuntimeException(implode(' ', $validator->errors()->all()));
        }

        $run = $this->start($validator->validated());
        $this->closingReply = trim($arguments['message']);

        return ['status' => 'started', 'subagentRun' => $run];
    }

    public function closingReply(): ?string
    {
        return $this->closingReply;
    }

    public function timeoutSeconds(): int
    {
        return config('agent.tool_timeout');
    }

    /**
     * One attempt: subagents that started must not start twice.
     */
    public function retryAttempts(): int
    {
        return 1;
    }
}
