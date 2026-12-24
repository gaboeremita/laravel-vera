<?php

namespace App\Services\AgentLoop\Tools;

use App\Contracts\GivenByProvider;
use App\Contracts\GivesWholeReply;
use App\Models\Conversations\Conversation;
use App\Prompts\Skills\DeliverReportToolPrompt;
use Illuminate\Support\Str;
use RuntimeException;

/**
 * Hands the user a finished report as the whole reply, once its form is right.
 */
class DeliverReportTool implements GivenByProvider, GivesWholeReply
{
    public const string NAME = 'deliver_report';

    private const string TITLE_AFTER_TAGS = '/^(\[(?!chart:)[a-z_]+:[^\]]*\]\s*)*# \S/i';

    private const string CHART = '/\[chart:([a-z0-9]+)\]/';

    private const string LONG_PERCENTAGE = '/\d[\d,]*\.\d{3,}\s?%/';

    private ?string $closingReply = null;

    public function __construct(private readonly Conversation $conversation) {}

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

        $corrections = $this->corrections($report);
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
        return $this->startsWithTitle(trim($reply)) ? ['report' => trim($reply)] : null;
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

    /**
     * @return list<string>
     */
    private function corrections(string $report): array
    {
        $drawn = $this->conversation->chartsDrawnSinceLastReply();
        $placed = Str::matchAll(self::CHART, $report);

        return collect([
            DeliverReportToolPrompt::LONG_PERCENTAGES => Str::matchAll(self::LONG_PERCENTAGE, $report),
            DeliverReportToolPrompt::REPEATED_CHARTS => $placed->duplicates(),
            DeliverReportToolPrompt::UNKNOWN_CHARTS => $placed->diff($drawn),
        ])
            ->filter->isNotEmpty()
            ->map(fn ($found, string $correction): string => sprintf($correction, $found->unique()->implode(', ')))
            ->values()
            ->when(! $this->startsWithTitle($report), fn ($corrections) => $corrections->prepend(DeliverReportToolPrompt::TITLE_FIRST))
            ->all();
    }

    private function startsWithTitle(string $report): bool
    {
        return preg_match(self::TITLE_AFTER_TAGS, $report) === 1;
    }
}
