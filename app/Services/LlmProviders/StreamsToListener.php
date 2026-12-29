<?php

namespace App\Services\LlmProviders;

use App\Contracts\AnswerBuilder;
use App\Contracts\HearsAnswer;

/**
 * Lets an LLM client be heard while it answers.
 */
trait StreamsToListener
{
    private ?HearsAnswer $listener = null;

    public function streamingTo(HearsAnswer $listener): static
    {
        $client = clone $this;
        $client->listener = $listener;

        return $client;
    }

    abstract private function answerBuilder(HearsAnswer $listener): AnswerBuilder;

    /**
     * @return array<string, mixed>
     */
    private function answerTo(LlmRequest $request): array
    {
        if ($this->listener === null) {
            return $request->send();
        }

        $this->listener->answerStarts();
        $answer = $request->stream($this->answerBuilder($this->listener));
        $this->listener->answerEnds();

        return $answer;
    }
}
