<?php

namespace App\Services\Chat;

use App\Models\Conversations\Conversation;
use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Cache;

/**
 * Answers a chat request once. The client sends the same request again, with
 * the same id, when the answer takes longer than its connection allows.
 */
class ChatRequestReplies
{
    /**
     * The reply to the request: the one it already got, the one being written,
     * or a new one when there is none or writing it failed.
     *
     * @param  Closure(): JsonResponse  $answer
     */
    public function once(Conversation $conversation, ?string $requestId, Closure $answer): JsonResponse
    {
        if ($requestId === null) {
            return $answer();
        }

        $key = "chat-reply:{$conversation->id}:{$requestId}";
        $writing = Cache::lock("{$key}:writing", ConversationTurnLock::USER_TURN_SECONDS);

        // PHP skips `finally` when it stops a request at its execution time limit.
        register_shutdown_function(fn () => $writing->release());

        return $writing->block(ConversationTurnLock::USER_TURN_SECONDS, function () use ($key, $answer): JsonResponse {
            $reply = Cache::get($key);
            if ($reply !== null) {
                return JsonResponse::fromJsonString($reply);
            }

            $response = $answer();
            Cache::put($key, $response->getContent(), ConversationTurnLock::USER_TURN_SECONDS);

            return $response;
        });
    }
}
