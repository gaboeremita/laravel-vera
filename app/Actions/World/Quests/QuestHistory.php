<?php

namespace App\Actions\World\Quests;

use App\Enums\World\EndingStatus;
use App\Enums\World\QuestOfferStatus;
use App\Enums\World\QuestStatus;
use App\Models\World\Quests\Quest;
use App\Models\World\Quests\QuestOffer;
use App\Models\World\Quests\WorldSessionCampaign;
use App\Models\World\Quests\WorldSessionQuest;
use App\Models\World\Sessions\WorldSession;
use Illuminate\Support\Collection;

/**
 * How a session's quests, their offers and its campaigns went, loaded once.
 */
class QuestHistory
{
    /**
     * @param  Collection<string, WorldSessionQuest>  $latestRuns  by quest key
     * @param  Collection<string, WorldSessionCampaign>  $campaignEndings  by campaign key
     * @param  array<string, array{pending: bool, lastAnswer: ?QuestOfferStatus, declined: int}>  $offers  by quest key; pending and lastAnswer are about the latest run
     */
    public function __construct(
        private readonly Collection $latestRuns,
        private readonly Collection $campaignEndings,
        private readonly array $offers,
    ) {}

    public static function for(WorldSession $session): self
    {
        $latestRuns = $session->questRuns()->with('quest')->orderBy('run')->get()->keyBy(fn (WorldSessionQuest $run) => $run->quest->key);

        return new self(
            $latestRuns,
            $session->campaignEndings()->with('campaign')->get()->keyBy(fn (WorldSessionCampaign $ending) => $ending->campaign->key),
            self::offers($session, $latestRuns),
        );
    }

    /**
     * Where another quest stands as quest conditions name it: offered,
     * active, declined or abandoned; otherwise its latest run's status, or
     * null when it has no run.
     */
    public function stateOf(string $questKey): ?string
    {
        $run = $this->latestRuns->get($questKey);
        if ($run === null) {
            return null;
        }

        $offers = $this->offers[$questKey] ?? ['pending' => false, 'lastAnswer' => null];
        if ($run->status === QuestStatus::Available) {
            return match (true) {
                $offers['pending'] => 'offered',
                in_array($offers['lastAnswer'], [QuestOfferStatus::Declined, QuestOfferStatus::Withdrawn], true) => 'declined',
                default => QuestStatus::Available->value,
            };
        }

        return $run->status->value;
    }

    /**
     * How many times the player turned down the quest's offers in the
     * session, across runs; offers left unanswered count as turned down.
     */
    public function declinedTimes(string $questKey): int
    {
        return $this->offers[$questKey]['declined'] ?? 0;
    }

    /**
     * Whether the latest run of another quest ended with the flag among its resulting flags.
     */
    public function endedWithFlag(string $questKey, string $flag): bool
    {
        return in_array($flag, $this->latestRuns->get($questKey)?->resultingFlags() ?? [], true);
    }

    /**
     * Whether every requirement of the quest holds: each names another
     * quest's latest run, or a campaign's ending, and how it ended.
     */
    public function requirementsMet(Quest $quest): bool
    {
        return collect($quest->requirements())->every(function (array $requirement): bool {
            $outcome = $requirement['outcome'] ?? 'ended';

            if (isset($requirement['campaign'])) {
                $ending = $this->campaignEndings->get($requirement['campaign']);
                if ($ending === null) {
                    return false;
                }

                return str_starts_with($outcome, 'tier:')
                    ? $ending->ending_status === EndingStatus::Written && ($ending->ending['tier'] ?? null) === substr($outcome, 5)
                    : in_array($outcome, ['ended', 'completed'], true);
            }

            $run = $this->latestRuns->get($requirement['quest'] ?? '');
            if ($run === null || ! $run->status->hasEnded()) {
                return false;
            }

            return match (true) {
                $outcome === 'ended' => true,
                str_starts_with($outcome, 'tier:') => $run->ending_status === EndingStatus::Written && ($run->ending['tier'] ?? null) === substr($outcome, 5),
                default => $run->status === QuestStatus::from($outcome),
            };
        });
    }

    /**
     * @param  Collection<string, WorldSessionQuest>  $latestRuns
     * @return array<string, array{pending: bool, lastAnswer: ?QuestOfferStatus, declined: int}>
     */
    private static function offers(WorldSession $session, Collection $latestRuns): array
    {
        $turnedDown = [QuestOfferStatus::Declined, QuestOfferStatus::Withdrawn];

        return QuestOffer::with('run.quest')->where('world_session_id', $session->id)->orderBy('id')->get()
            ->groupBy(fn (QuestOffer $offer) => $offer->run->quest->key)
            ->map(function (Collection $offers, string $key) use ($latestRuns, $turnedDown): array {
                $onLatest = $offers->where('world_session_quest_id', $latestRuns->get($key)?->id);

                return [
                    'pending' => $onLatest->contains('status', QuestOfferStatus::Pending),
                    'lastAnswer' => $onLatest->where('status', '!==', QuestOfferStatus::Pending)->last()?->status,
                    'declined' => $offers->filter(fn (QuestOffer $offer) => in_array($offer->status, $turnedDown, true))->count(),
                ];
            })
            ->all();
    }
}
