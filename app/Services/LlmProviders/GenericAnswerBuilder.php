<?php

namespace App\Services\LlmProviders;

use App\Contracts\AnswerBuilder;
use App\Contracts\HearsAnswer;

/**
 * Puts together an answer that an OpenAI-compatible API streams.
 */
final class GenericAnswerBuilder implements AnswerBuilder
{
    private string $content = '';

    private string $thinking = '';

    /** @var array<int, array{id: ?string, function: array{name: string, arguments: string}}> */
    private array $toolCalls = [];

    /** @var ?array<string, mixed> */
    private ?array $usage = null;

    private bool $isComplete = false;

    public function __construct(private readonly ?string $thinkingKey, private readonly HearsAnswer $listener) {}

    public function add(array $event): void
    {
        $choice = $event['choices'][0] ?? [];
        $delta = $choice['delta'] ?? [];

        $this->usage = $event['usage'] ?? $this->usage;
        $this->isComplete = $this->isComplete || isset($choice['finish_reason']);

        $thinking = $this->thinkingKey ? ($delta[$this->thinkingKey] ?? '') : '';
        if ($thinking !== '') {
            $this->thinking .= $thinking;
            $this->listener->hearThinking($thinking);
        }

        $content = $delta['content'] ?? '';
        if ($content !== '') {
            $this->content .= $content;
            $this->listener->hearReply($content);
        }

        foreach ($delta['tool_calls'] ?? [] as $position => $part) {
            $this->addToToolCall($part['index'] ?? $position, $part);
        }
    }

    public function isComplete(): bool
    {
        return $this->isComplete;
    }

    public function answer(): array
    {
        return [
            'choices' => [['message' => [
                'content' => $this->content,
                ...($this->thinking !== '' ? [$this->thinkingKey => $this->thinking] : []),
                'tool_calls' => array_values($this->toolCalls),
            ]]],
            'usage' => $this->usage,
        ];
    }

    /**
     * The first part of a call names it, and the others go on with its arguments.
     *
     * @param  array{id?: ?string, function?: array{name?: ?string, arguments?: ?string}}  $part
     */
    private function addToToolCall(int $index, array $part): void
    {
        $call = $this->toolCalls[$index] ?? ['id' => null, 'function' => ['name' => '', 'arguments' => '']];

        $this->toolCalls[$index] = [
            'id' => $call['id'] ?? $part['id'] ?? null,
            'function' => [
                'name' => $call['function']['name'] ?: ($part['function']['name'] ?? ''),
                'arguments' => $call['function']['arguments'].($part['function']['arguments'] ?? ''),
            ],
        ];
    }
}
