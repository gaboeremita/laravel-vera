<?php

namespace App\Exceptions;

use Illuminate\Http\JsonResponse;
use RuntimeException;

/**
 * A chat message the assistant can't answer as sent, such as a command
 * without its description or an assistant set up without a model it needs.
 */
class ChatTurnRejected extends RuntimeException
{
    public function render(): JsonResponse
    {
        return response()->json(['message' => $this->getMessage()], 422);
    }
}
