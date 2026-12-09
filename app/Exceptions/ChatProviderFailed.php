<?php

namespace App\Exceptions;

use Illuminate\Http\JsonResponse;
use RuntimeException;
use Throwable;

/**
 * The model, or a generation service a chat turn relies on, failed to answer.
 */
class ChatProviderFailed extends RuntimeException
{
    public static function from(Throwable $previous): self
    {
        return new self($previous->getMessage(), previous: $previous);
    }

    public function render(): JsonResponse
    {
        return response()->json(['message' => $this->getMessage()], 502);
    }
}
