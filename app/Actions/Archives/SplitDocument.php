<?php

namespace App\Actions\Archives;

use League\CommonMark\Environment\Environment;
use League\CommonMark\Extension\CommonMark\CommonMarkCoreExtension;
use League\CommonMark\Extension\CommonMark\Node\Block\Heading;
use League\CommonMark\Parser\MarkdownParser;

/**
 * Splits a Markdown document into parts a model can read one at a time. A part
 * holds whole sections, and only a section too long for one is split, between
 * its paragraphs, lists and tables. Each part starts with the headings it is under.
 */
class SplitDocument
{
    private const int PART_LENGTH = 12000;

    /**
     * @return list<string>
     */
    public function handle(string $content): array
    {
        $parts = [];
        $part = '';
        $headings = [];

        foreach ($this->pieces($content) as ['text' => $text, 'level' => $level, 'heading' => $heading]) {
            $above = $level === null ? $headings : array_filter($headings, fn (int $other) => $other < $level, ARRAY_FILTER_USE_KEY);

            if ($part !== '' && mb_strlen($part) + mb_strlen($text) > self::PART_LENGTH) {
                $parts[] = $part;
                $part = '';
            }

            $part = $part === '' ? implode("\n\n", [...$above, $text]) : "{$part}\n{$text}";
            $headings = $level === null ? $above : $above + [$level => $heading];
        }

        return array_values(array_filter([...$parts, $part], filled(...)));
    }

    /**
     * Whole sections, and the blocks of the ones too long for a part.
     *
     * @return list<array{text: string, level: ?int, heading: ?string}>
     */
    private function pieces(string $content): array
    {
        $sections = [];
        foreach ($this->blocks($content) as $block) {
            if ($sections === [] || $block['level'] !== null) {
                $sections[] = [];
            }
            $sections[array_key_last($sections)][] = $block;
        }

        return collect($sections)->flatMap(function (array $blocks): array {
            $text = implode("\n", array_column($blocks, 'text'));

            return mb_strlen($text) > self::PART_LENGTH ? $blocks : [[...$blocks[0], 'text' => $text]];
        })->all();
    }

    /**
     * @return list<array{text: string, level: ?int, heading: ?string}>
     */
    private function blocks(string $content): array
    {
        $lines = preg_split('/\r\n|\n|\r/', $content);
        $environment = (new Environment)->addExtension(new CommonMarkCoreExtension);
        $nodes = [...(new MarkdownParser($environment))->parse($content)->children()];
        $blocks = [];

        foreach ($nodes as $index => $node) {
            $start = $index === 0 ? 0 : $node->getStartLine() - 1;
            $end = isset($nodes[$index + 1]) ? $nodes[$index + 1]->getStartLine() - 1 : count($lines);
            $text = implode("\n", array_slice($lines, $start, $end - $start));
            $isHeading = $node instanceof Heading;

            $blocks[] = ['text' => $text, 'level' => $isHeading ? $node->getLevel() : null, 'heading' => $isHeading ? trim($text) : null];
        }

        return $blocks;
    }
}
