<?php

namespace App\Actions\World\Quests;

use App\Enums\World\QuestEventType;
use App\Enums\World\QuestOfferStatus;
use App\Events\World\Quests\QuestStateChanged;
use App\Models\World\Quests\QuestOffer;
use App\Models\World\Sessions\WorldSession;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Withdraws offers the player never answered; their quests stay available.
 */
class WithdrawQuestOffers
{
    public function __construct(private readonly RecordQuestEvent $recordQuestEvent) {}

    /**
     * @param  Builder<QuestOffer>|HasMany<QuestOffer, WorldSession>  $offers
     */
    public function handle(Builder|HasMany $offers): void
    {
        $offers->where('status', QuestOfferStatus::Pending)->with('run.quest')->get()->each(function (QuestOffer $offer): void {
            $offer->update(['status' => QuestOfferStatus::Withdrawn, 'answered_at' => now()]);
            $this->recordQuestEvent->handle($offer->run, QuestEventType::OfferWithdrawn);
            QuestStateChanged::dispatch($offer->world_session_id, "The user left \"{$offer->run->quest->title}\" unanswered");
        });
    }
}
