<?php

namespace App\Services\AgentLoop\Tools;

use App\Contracts\AgentTool;
use App\DTOs\DataTable;
use App\Models\Conversations\Conversation;
use App\Prompts\Programs\RunProgramToolPrompt;
use App\Services\Programs\ProgramRunner;
use RuntimeException;

/**
 * Lets an assistant calculate with a Python program, which can call the tools it is given.
 */
class RunProgramTool implements AgentTool
{
    public const string NAME = 'run_program';

    /**
     * @param  AgentTool[]  $tools  the ones programs can call, which change nothing
     */
    public function __construct(
        private readonly ProgramRunner $programRunner,
        private readonly Conversation $conversation,
        private readonly array $tools,
    ) {}

    public function name(): string
    {
        return self::NAME;
    }

    public function description(): string
    {
        return (new RunProgramToolPrompt(array_map(ProgramRunner::functionName(...), array_values($this->tools))))->text();
    }

    public function parameters(): array
    {
        return [
            'type' => 'object',
            'properties' => ['code' => ['type' => 'string', 'description' => RunProgramToolPrompt::CODE]],
            'required' => ['code'],
        ];
    }

    /**
     * @return array{resultId?: string, result?: string, printed?: string, error?: string}
     */
    public function handle(array $arguments): array
    {
        if (blank($arguments['code'] ?? null)) {
            throw new RuntimeException('Missing required "code" argument.');
        }

        $ending = $this->programRunner->run($arguments['code'], [new EarlierResultTool($this->conversation), ...$this->tools]);

        return [...DataTable::idOf($ending['result'] ?? ''), ...$ending];
    }

    /**
     * The program's own limit comes first, so its container can say it was reached.
     */
    public function timeoutSeconds(): int
    {
        return config('agent.program_timeout') + 15;
    }

    public function retryAttempts(): int
    {
        return 1;
    }
}
