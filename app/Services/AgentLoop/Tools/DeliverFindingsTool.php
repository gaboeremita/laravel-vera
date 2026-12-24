<?php

namespace App\Services\AgentLoop\Tools;

use App\Contracts\GivenByProvider;
use App\Contracts\RequiredToFinish;
use App\Prompts\Subagents\DeliverFindingsToolPrompt;
use RuntimeException;

/**
 * Hands a subagent's finished work to the assistant that started it.
 */
class DeliverFindingsTool implements GivenByProvider, RequiredToFinish
{
    public const string NAME = 'deliver_findings';

    private ?string $closingReply = null;

    public function name(): string
    {
        return self::NAME;
    }

    public function description(): string
    {
        return (new DeliverFindingsToolPrompt)->text();
    }

    public function parameters(): array
    {
        return [
            'type' => 'object',
            'properties' => [
                'answer' => ['type' => 'string', 'description' => DeliverFindingsToolPrompt::ANSWER],
                'support' => ['type' => 'string', 'description' => DeliverFindingsToolPrompt::SUPPORT],
            ],
            'required' => ['answer', 'support'],
        ];
    }

    /**
     * @return array{status: string}
     */
    public function handle(array $arguments): array
    {
        $answer = trim((string) ($arguments['answer'] ?? ''));

        if ($answer === '') {
            throw new RuntimeException(DeliverFindingsToolPrompt::EMPTY_ANSWER);
        }

        $support = trim((string) ($arguments['support'] ?? ''));
        $this->closingReply = $support === '' ? $answer : "{$answer}\n\n---\n\n{$support}";

        return ['status' => 'delivered'];
    }

    public function argumentsFor(string $reply): ?array
    {
        return null;
    }

    public function reminder(): string
    {
        return DeliverFindingsToolPrompt::REMINDER;
    }

    public function closingReply(): ?string
    {
        return $this->closingReply;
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
