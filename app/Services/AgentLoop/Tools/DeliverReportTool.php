<?php

namespace App\Services\AgentLoop\Tools;

use App\Actions\Reports\FindReportCorrections;
use App\Contracts\GivenByProvider;
use App\Contracts\GivesWholeReply;
use App\Models\Conversations\Conversation;
use App\Prompts\Skills\DeliverReportToolPrompt;
use RuntimeException;

/**
 * Hands the user a finished report as the whole reply, once its form is right.
 */
class DeliverReportTool implements GivenByProvider, GivesWholeReply
{
    public const string NAME = 'deliver_report';

    private ?string $closingReply = null;

    public function __construct(
        private readonly FindReportCorrections $findReportCorrections,
        private readonly Conversation $conversation,
    ) {}

    public function name(): string
    {
        return self::NAME;
    }

    public function description(): string
    {
        return (new DeliverReportToolPrompt)->text();
    }

    public function parameters(): array
    {
        return [
            'type' => 'object',
            'properties' => ['report' => ['type' => 'string', 'description' => DeliverReportToolPrompt::REPORT]],
            'required' => ['report'],
        ];
    }

    /**
     * @return array{status: string}
     */
    public function handle(array $arguments): array
    {
        $report = trim((string) ($arguments['report'] ?? ''));

        $corrections = $this->findReportCorrections->handle($this->conversation, $report);
        if ($corrections !== []) {
            throw new RuntimeException(implode("\n", $corrections));
        }

        $this->closingReply = $report;

        return ['status' => 'delivered'];
    }

    /**
     * @return array{report: string}|null
     */
    public function argumentsFor(string $reply): ?array
    {
        return $this->findReportCorrections->startsWithTitle(trim($reply)) ? ['report' => trim($reply)] : null;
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
