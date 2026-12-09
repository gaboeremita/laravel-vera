<?php

namespace App\Jobs\World;

use App\Actions\World\Quests\JudgeQuestionAction;
use App\Actions\World\Quests\OfferQuestionStatus;
use App\Actions\World\Quests\RecordQuestEvent;
use App\Enums\World\QuestEventType;
use App\Enums\World\QuestStatus;
use App\Events\World\Quests\QuestQuestionJudged;
use App\Models\Conversations\Conversation;
use App\Models\World\Quests\Quest;
use App\Models\World\Residents\WorldResident;
use App\Models\World\Quests\WorldSessionQuest;
use Illuminate\Contracts\Queue\ShouldBeUnique;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Throwable;

/**
 * Checks a question a resident signalled. Only one check per run and
 * question runs at a time; a signal while one is waiting adds nothing.
 */
class JudgeQuestion implements ShouldBeUnique, ShouldQueue
{
    use Queueable;

    public int $timeout = 120;

    public function __construct(public int $runId, public string $questionId, public int $conversationId, public int $residentId) {}

    public function uniqueId(): string
    {
        return "{$this->runId}:{$this->questionId}";
    }

    public function handle(JudgeQuestionAction $judgeQuestion, RecordQuestEvent $recordQuestEvent): void
    {
        $run = WorldSessionQuest::with(['quest', 'worldSession.worldUser.world'])->find($this->runId);
        $conversation = Conversation::find($this->conversationId);
        $question = $run?->quest->question($this->questionId);
        if ($run === null || $conversation === null || $question === null) {
            return;
        }

        try {
            $answer = $judgeQuestion->handle($run, $question, $conversation, WorldResident::with('assistant')->find($this->residentId)?->assistant->name ?? 'The resident');
        } catch (Throwable $exception) {
            report($exception);
            $recordQuestEvent->handle($run, QuestEventType::QuestionJudged, payload: ['question' => $this->questionId, 'met' => false, 'error' => $exception->getMessage(), ...OfferQuestionStatus::textHash($run, $this->questionId)]);

            return;
        }

        $recordQuestEvent->handle($run, QuestEventType::QuestionJudged, payload: ['question' => $this->questionId, ...$answer, 'conversationId' => $this->conversationId, ...OfferQuestionStatus::textHash($run, $this->questionId)]);

        $run->refresh();
        if ($answer['met'] && $run->status === QuestStatus::Active && $this->questionId !== Quest::OFFER_QUESTION_ID) {
            $run->mergeState(['questions' => [...($run->state['questions'] ?? []), $this->questionId => true]]);
            $run->save();
            QuestQuestionJudged::dispatch($run->world_session_id);
        }
    }
}
