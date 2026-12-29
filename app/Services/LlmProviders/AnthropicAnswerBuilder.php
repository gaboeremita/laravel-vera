<?php

namespace App\Services\LlmProviders;

use App\Contracts\AnswerBuilder;
use App\Contracts\HearsAnswer;

/**
 * Puts together an answer that the Anthropic Messages API streams.
 */
final class AnthropicAnswerBuilder implements AnswerBuilder
{
    /** @var array<int, array<string, mixed>> */
    private array $blocks = [];

    /** @var array<int, string> the arguments of tool calls, which arrive as pieces of JSON */
    private array $inputs = [];

    /** @var ?array<string, mixed> */
    private ?array $usage = null;

    private bool $isComplete = false;

    public function __construct(private readonly HearsAnswer $listener) {}

    public function add(array $event): void
    {
        match ($event['type']) {
            'message_start' => $this->usage = $event['message']['usage'] ?? null,
            'content_block_start' => $this->blocks[$event['index']] = $event['content_block'],
            'content_block_delta' => $this->addToBlock($event['index'], $event['delta']),
            'message_delta' => $this->usage = isset($event['usage']) ? [...$this->usage ?? [], ...$event['usage']] : $this->usage,
            'message_stop' => $this->isComplete = true,
            default => null,
        };
    }

    public function isComplete(): bool
    {
        return $this->isComplete;
    }

    public function answer(): array
    {
        $blocks = $this->blocks;
        foreach (array_filter($this->inputs, filled(...)) as $index => $json) {
            $blocks[$index]['input'] = json_decode($json, associative: true, flags: JSON_THROW_ON_ERROR);
        }

        return ['content' => array_values($blocks), 'usage' => $this->usage];
    }

    /**
     * @param  array{type: string, text?: string, thinking?: string, partial_json?: string}  $delta
     */
    private function addToBlock(int $index, array $delta): void
    {
        switch ($delta['type']) {
            case 'text_delta':
                $this->blocks[$index]['text'] .= $delta['text'];
                $this->listener->hearReply($delta['text']);
                break;
            case 'thinking_delta':
                $this->blocks[$index]['thinking'] .= $delta['thinking'];
                $this->listener->hearThinking($delta['thinking']);
                break;
            case 'input_json_delta':
                $this->inputs[$index] = ($this->inputs[$index] ?? '').$delta['partial_json'];
                break;
        }
    }
}
