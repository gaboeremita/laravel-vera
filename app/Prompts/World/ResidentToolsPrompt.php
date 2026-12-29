<?php

namespace App\Prompts\World;

use App\Prompts\Prompt;
use App\Services\AgentLoop\ToolCatalog;

/**
 * Which of the world tools their instructions name a resident has, when the
 * user picked only some; blank when they have them all.
 */
class ResidentToolsPrompt extends Prompt
{
    /**
     * @param  list<string>  $picked  the names of the tools the user picked for them
     */
    public function __construct(private readonly array $picked) {}

    protected function parts(): array
    {
        $worldTools = ToolCatalog::namesInGroup('world');
        $theirs = array_values(array_intersect($worldTools, $this->picked));

        return match (count($theirs)) {
            count($worldTools) => [],
            0 => ['You act in this world with your words alone. Stay within what words can do.'],
            default => ['Of the world tools named in your instructions, yours are: '.implode(', ', $theirs).'. Act through these, and stay within what they and your words can do.'],
        };
    }
}
