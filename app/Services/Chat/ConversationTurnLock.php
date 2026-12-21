<?php

namespace App\Services\Chat;

use App\Exceptions\ChatTurnRejected;
use App\Models\Conversations\Conversation;
use Closure;
use Illuminate\Contracts\Cache\Lock;
use Illuminate\Support\Facades\Cache;

/**
 * Keeps the turns an assistant takes on their own, after their subagents, apart
 * from the user's in the same conversation.
 */
class ConversationTurnLock
{
    /**
     * How long a user's turn keeps the conversation when its request died without ending it.
     */
    public const int USER_TURN_SECONDS = 960;

    /**
     * @template T
     *
     * @param  Closure(): T  $turn
     * @return T
     *
     * @throws ChatTurnRejected while the assistant continues on their own
     */
    public function duringUserTurn(Conversation $conversation, Closure $turn): mixed
    {
        $userTurn = $this->userTurn($conversation);
        $isHeldHere = $userTurn->get();

        try {
            if ($this->continuation($conversation)->isLocked()) {
                throw new ChatTurnRejected('The assistant is still writing an answer. Send your message when it is done.');
            }

            return $turn();
        } finally {
            if ($isHeldHere) {
                $userTurn->release();
            }
        }
    }

    /**
     * @param  string  $run  the subagents it continues; the same run gets back a lock that a killed process left
     * @param  Closure(): void  $turn
     * @return bool whether it ran, which it doesn't while another turn is going on
     */
    public function duringContinuation(Conversation $conversation, string $run, Closure $turn): bool
    {
        return $this->continuation($conversation, $run)->get(function () use ($conversation, $turn): bool {
            if ($this->userTurn($conversation)->isLocked()) {
                return false;
            }

            $turn();

            return true;
        });
    }

    /**
     * Lets the conversation go on after a continuation whose process was killed.
     */
    public function endContinuation(Conversation $conversation): void
    {
        $this->continuation($conversation)->forceRelease();
    }

    private function userTurn(Conversation $conversation): Lock
    {
        return Cache::lock("user-turn:{$conversation->id}", self::USER_TURN_SECONDS);
    }

    private function continuation(Conversation $conversation, ?string $run = null): Lock
    {
        return Cache::lock("subagent-continuation:{$conversation->id}", config('queue.connections.subagents.retry_after'), $run);
    }
}
