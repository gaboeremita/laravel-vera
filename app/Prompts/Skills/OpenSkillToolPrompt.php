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
                Opens a skill: the tested method for one kind of work, with its steps, guides and code. Open a skill only when the user asks for the exact work its description names, or when the task you were given names the skill. A skill starts long work that the user waits for, so a question about the same subject is not a reason to open one: answer it directly with your other tools. When you are not sure, answer directly.
                The word "report" on its own asks for a short one, whatever its subject or format, because most people who say it want a few figures now. Open a skill that writes a full report only when the user says they want the full, complete or in-depth version, or names the skill.
                For the work a skill is made for, open it before you start and work the way it says, since its method and code are more reliable than a new approach. Open each of its other files when the skill tells you to. Once the work is delivered, answer the questions that follow directly too.
                A skill stays open for the rest of the conversation, so read one you already opened from above.
                TEXT,
            implode("\n", array_map(fn (McpSkill $skill): string => "- {$skill->name()}: {$skill->description()}", $this->skills)),
        ];
    }
}
