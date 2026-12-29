<?php

namespace App\Contracts;

/**
 * Hears each answer of a model while it is being written. The complete answer
 * is still what the provider returns.
 */
interface HearsAnswer
{
    public function answerStarts(): void;

    public function hearThinking(string $text): void;

    public function hearReply(string $text): void;

    public function answerEnds(): void;
}
