<?php

namespace App\Prompts\Skills;

use App\Prompts\Prompt;
use App\Services\Mcp\McpSkill;

/**
 * Tells an assistant which skills there are and how to use one.
 */
class OpenSkillToolPrompt extends Prompt
{
    public const string SKILL = 'The skill to open.';

    public const string FILE = 'One of the files the skill names, such as references/report.md. Leave it out to open the skill itself.';

    /**
     * @param  list<McpSkill>  $skills
     */
    public function __construct(private readonly array $skills) {}

    protected function parts(): array
    {
        return [
            <<<'TEXT'
                Opens a skill: the tested method for one kind of work, with its steps, guides and code. When a request matches a skill below, open it before you start and work the way it says, since its method and code are more reliable than a new approach. Open each of its other files when the skill tells you to.
                A skill stays open for the rest of the conversation, so read one you already opened from above.
                TEXT,
            implode("\n", array_map(fn (McpSkill $skill): string => "- {$skill->name()}: {$skill->description()}", $this->skills)),
        ];
    }
}
