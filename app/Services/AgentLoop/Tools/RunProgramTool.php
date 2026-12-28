<?php

namespace App\Services\AgentLoop\Tools;

use App\Contracts\AgentTool;
use App\Helpers\ShortId;
use App\Models\Conversations\Conversation;
use App\Prompts\Programs\RunProgramToolPrompt;
use App\Services\Mcp\McpSkill;
use App\Services\Programs\ProgramRunner;
use Illuminate\Support\Arr;
use RuntimeException;

/**
 * Lets an assistant calculate with a Python program, which can call the tools it is given.
 */
class RunProgramTool implements AgentTool
{
    public const string NAME = 'run_program';

    /**
     * @param  AgentTool[]  $tools  the ones programs can call, which change nothing
     * @param  list<McpSkill>  $skills  the ones whose code programs can use
     * @param  RunProgramToolPrompt  $prompt  when to write a program and what it can call
     * @param  list<array{arguments: array{code: string, skill?: string}}>  $sharedPrograms  the ones that run before its own
     * @param  bool  $canShare  whether its programs can run for the subagents too
     */
    public function __construct(
        private readonly ProgramRunner $programRunner,
        private readonly Conversation $conversation,
        private readonly array $tools,
        private readonly array $skills,
        private readonly RunProgramToolPrompt $prompt,
        private array $sharedPrograms = [],
        private readonly bool $canShare = false,
    ) {}

    public function name(): string
    {
        return self::NAME;
    }

    public function description(): string
    {
        return $this->prompt->text();
    }

    public function parameters(): array
    {
        return [
            'type' => 'object',
            'properties' => [
                'code' => ['type' => 'string', 'description' => RunProgramToolPrompt::CODE],
                ...($this->skills === [] ? [] : ['skill' => [
                    'type' => 'string',
                    'enum' => array_map(fn (McpSkill $skill): string => $skill->name(), $this->skills),
                    'description' => RunProgramToolPrompt::SKILL,
                ]]),
                ...($this->canShare ? ['share' => ['type' => 'boolean', 'description' => RunProgramToolPrompt::SHARE]] : []),
            ],
            'required' => ['code'],
        ];
    }

    /**
     * @return array{resultId?: string, result?: string, printed?: string, tables?: string, about?: list<array<string, mixed>>, error?: string, note?: string, dataTrail: array{startsEmpty: bool, requests: list<array<string, mixed>>}}
     */
    public function handle(array $arguments): array
    {
        if (blank($arguments['code'] ?? null)) {
            throw new RuntimeException('Missing required "code" argument.');
        }

        $isShared = $this->canShare && ($arguments['share'] ?? false) === true;
        if ($isShared) {
            $this->programRunner->startOver();
        }

        $isFirst = ! $this->programRunner->isRunning();
        $sharedRequests = $isFirst ? $this->runSharedPrograms() : [];

        $ending = $this->run($arguments);
        $requests = $ending['requests'] ?? [];
        $note = $this->prompt->noteAfter(count($requests));

        if (isset($ending['error'])) {
            $ending['error'] .= $this->hintsFor($ending['error'], $arguments, $isFirst);
        } elseif ($isShared) {
            $this->sharedPrograms[] = ['arguments' => $arguments];
            $note = RunProgramToolPrompt::SHARED;
        }

        return [
            ...(isset($ending['error']) ? [] : ['resultId' => ShortId::make()]),
            ...Arr::except($ending, 'requests'),
            ...($note === null ? [] : ['note' => $note]),
            'dataTrail' => ['startsEmpty' => $isFirst, 'requests' => [...$sharedRequests, ...$requests]],
        ];
    }

    /**
     * @return list<array<string, mixed>> what they asked their tools for
     *
     * @throws RuntimeException when one fails, since the program after it counts on what they define
     */
    private function runSharedPrograms(): array
    {
        $requests = [];

        foreach ($this->sharedPrograms as $program) {
            $ending = $this->run($program['arguments']);

            if (isset($ending['error'])) {
                $this->programRunner->startOver();

                throw new RuntimeException("Your program has not run, because a shared program that runs before it failed: {$ending['error']}");
            }

            $requests = [...$requests, ...$ending['requests'] ?? []];
        }

        return $requests;
    }

    /**
     * @param  array{code: string, skill?: string}  $arguments
     * @return array{result?: string, printed?: string, error?: string, tables?: string, about?: list<array<string, mixed>>, requests?: list<array<string, mixed>>}
     */
    private function run(array $arguments): array
    {
        $modules = filled($arguments['skill'] ?? null) ? McpSkill::named($arguments['skill'], $this->skills)->modules() : [];

        return $this->programRunner->run($arguments['code'], [new EarlierResultTool($this->conversation), ...$this->tools], $modules);
    }

    /**
     * What the error alone doesn't tell the agent.
     *
     * @param  array{code: string, skill?: string}  $arguments
     */
    private function hintsFor(string $error, array $arguments, bool $isFirst): string
    {
        $hints = array_filter([
            RunProgramToolPrompt::NOTHING_DEFINED => ! $this->programRunner->isRunning() || ($isFirst && str_contains($error, 'NameError')),
            RunProgramToolPrompt::SKILL_LEFT_OUT => blank($arguments['skill'] ?? null) && $this->skills !== [] && str_contains($error, 'ModuleNotFoundError'),
        ]);

        return implode('', array_map(fn (string $hint): string => "\n{$hint}", array_keys($hints)));
    }

    /**
     * The limit of each program comes first, so its container can say it was reached.
     */
    public function timeoutSeconds(): int
    {
        return config('agent.program_timeout') * (count($this->sharedPrograms) + 1) + 15;
    }

    public function retryAttempts(): int
    {
        return 1;
    }
}
