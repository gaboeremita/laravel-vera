<?php

namespace App\Jobs;

use App\DTOs\IncomingChatMessage;
use App\DTOs\SubagentContinuation;
use App\Enums\ContinuationStatus;
use App\Enums\SubagentStatus;
use App\Events\ConversationContinued;
use App\Models\Conversations\Conversation;
use App\Models\Conversations\Subagent;
use App\Prompts\Subagents\FindingsPrompt;
use App\Services\Chat\Channels\WebChat;
use App\Services\Chat\ChatTurnRunner;
use App\Services\Chat\ConversationTurnLock;
use DateTimeInterface;
use Illuminate\Contracts\Queue\ShouldBeUnique;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Queue\MaxAttemptsExceededException;
use Illuminate\Queue\TimeoutExceededException;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Has an assistant go on with what their subagents found, once the user's own
 * turn in the conversation is over.
 */
class ContinueAfterSubagents implements ShouldBeUnique, ShouldQueue
{
    use Queueable;

    public const int RETRY_SECONDS = 3;

    public int $timeout;

    public bool $failOnTimeout = true;

    /**
     * It waits for the user's turn by going back to the queue, but runs once, since every try is paid for.
     */
    public int $maxExceptions = 1;

    public function __construct(public string $run)
    {
        $this->onConnection('subagents');
        $this->timeout = config('agent.subagent_timeout') + config('agent.subagent_grace');
    }

    /**
     * The last two subagents of a run can finish at the same moment.
     */
    public function uniqueId(): string
    {
        return $this->run;
    }

    public function retryUntil(): DateTimeInterface
    {
        return now()->addSeconds(2 * ConversationTurnLock::USER_TURN_SECONDS);
    }

    public function handle(ConversationTurnLock $turnLock, ChatTurnRunner $chatTurnRunner, WebChat $channel): void
    {
        $subagents = $this->subagents();
        if ($subagents->every(fn (Subagent $subagent): bool => $subagent->status === SubagentStatus::Stopped)) {
            return;
        }

        $question = $subagents->first()->message;
        $conversation = $question->conversation;
        $afterMessageId = null;

        $hasRun = $turnLock->duringContinuation($conversation, $this->run, function () use ($subagents, $question, $conversation, $chatTurnRunner, $channel, &$afterMessageId): void {
            $afterMessageId = $conversation->messages()->max('id');
            ConversationContinued::dispatch($conversation, ContinuationStatus::Writing);

            $chatTurnRunner->run(new IncomingChatMessage(
                channel: $channel,
                assistantUser: $conversation->assistantUser(),
                conversation: $conversation,
                content: (new FindingsPrompt($subagents))->text(),
                continuation: new SubagentContinuation($question, $subagents->first()->kind, now()->addSeconds(config('agent.subagent_timeout'))),
            ));
        });

        if (! $hasRun) {
            $this->release(self::RETRY_SECONDS);

            return;
        }

        ConversationContinued::dispatch($conversation, ContinuationStatus::Done, $afterMessageId);
    }

    public function failed(Throwable $exception): void
    {
        Log::error('An assistant could not continue after their subagents', [
            'run' => $this->run,
            'error' => $exception->getMessage(),
        ]);

        $conversation = $this->conversation();
        if ($conversation === null) {
            return;
        }

        if ($exception instanceof TimeoutExceededException) {
            app(ConversationTurnLock::class)->endContinuation($conversation);
        }

        ConversationContinued::dispatch($conversation, ContinuationStatus::Failed, failureReason: $exception instanceof MaxAttemptsExceededException ? 'it ran out of time' : $exception->getMessage());
    }

    /**
     * @return Collection<int, Subagent>
     */
    private function subagents(): Collection
    {
        return Subagent::inRun($this->run)->with('message.conversation')->get();
    }

    private function conversation(): ?Conversation
    {
        return $this->subagents()->first()?->message->conversation;
    }
}
