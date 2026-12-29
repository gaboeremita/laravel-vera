<?php

namespace App\Prompts;

use Stringable;

/**
 * A text sent to a language model. Each one is a class in its domain's folder,
 * which takes what the text depends on in its constructor.
 */
abstract class Prompt implements Stringable
{
    /**
     * The parts of the text in order. Blank ones are left out.
     *
     * @return list<string>
     */
    abstract protected function parts(): array;

    public function text(): string
    {
        return implode("\n\n", array_filter($this->parts(), filled(...)));
    }

    public function __toString(): string
    {
        return $this->text();
    }

    /**
     * Material between tags, which keeps it apart from the instructions; blank without any.
     */
    protected function tagged(string $tag, string $material): string
    {
        return blank($material) ? '' : "<{$tag}>\n{$material}\n</{$tag}>";
    }
}
