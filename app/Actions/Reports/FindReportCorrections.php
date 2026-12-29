<?php

namespace App\Actions\Reports;

use App\Actions\Sources\FindSources;
use App\Helpers\CitedText;
use App\Models\Conversations\Conversation;
use App\Prompts\Skills\DeliverReportToolPrompt;
use Illuminate\Support\Str;

/**
 * Checks the form of a report: its title, figures, charts and citations. Whether
 * a source supports a statement is for its reader to judge.
 */
class FindReportCorrections
{
    private const string TITLE_AFTER_TAGS = '/^(\[(?!chart:)[a-z_]+:[^\]]*\]\s*)*# \S/i';

    private const string CHART = '/\[chart:([a-z0-9]+)\]/';

    private const string LONG_PERCENTAGE = '/\d[\d,]*\.\d{3,}\s?%/';

    public function __construct(private readonly FindSources $findSources) {}

    /**
     * @return list<string> what the assistant has to correct before the user gets it
     */
    public function handle(Conversation $conversation, string $report): array
    {
        $placed = Str::matchAll(self::CHART, $report);
        $marked = collect(CitedText::marked($report));
        $described = collect(CitedText::described($report));
        $cited = $marked->merge($described)->unique();

        return collect([
            DeliverReportToolPrompt::LONG_PERCENTAGES => Str::matchAll(self::LONG_PERCENTAGE, $report),
            DeliverReportToolPrompt::REPEATED_CHARTS => $placed->duplicates(),
            DeliverReportToolPrompt::UNKNOWN_CHARTS => $placed->diff($conversation->chartsDrawnSinceLastReply()),
            DeliverReportToolPrompt::UNDESCRIBED_SOURCES => $marked->diff($described),
            DeliverReportToolPrompt::UNMARKED_SOURCES => $described->diff($marked),
            DeliverReportToolPrompt::UNKNOWN_SOURCES => $cited->isEmpty() ? $cited : $cited->diff($this->findSources->handle($conversation, $cited->values()->all())->keys()),
        ])
            ->filter->isNotEmpty()
            ->map(fn ($found, string $correction): string => sprintf($correction, $found->unique()->implode(', ')))
            ->values()
            ->when(! $this->startsWithTitle($report), fn ($corrections) => $corrections->prepend(DeliverReportToolPrompt::TITLE_FIRST))
            ->all();
    }

    public function startsWithTitle(string $report): bool
    {
        return preg_match(self::TITLE_AFTER_TAGS, $report) === 1;
    }
}
