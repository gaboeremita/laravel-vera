<?php

namespace App\Services\AgentLoop\Tools;

use App\Contracts\GivenByProvider;
use App\Contracts\StartsLongTask;
use App\Prompts\Skills\OpenSkillToolPrompt;
use App\Services\Mcp\McpSkill;

/**
 * Lets an assistant read a skill: its instructions first, then the files they point to.
 */
class OpenSkillTool implements GivenByProvider, StartsLongTask
{
    public const string NAME = 'open_skill';

    /**
     * @param  non-empty-list<McpSkill>  $skills
     * @param  list<string>  $opened  the names of the skills already open in the conversation
     */
    public function __construct(private readonly array $skills, private array $opened = []) {}

    public function name(): string
    {
        return self::NAME;
    }

    public function description(): string
    {
        return (new OpenSkillToolPrompt($this->skills))->text();
    }

    public function parameters(): array
    {
        return [
            'type' => 'object',
            'properties' => [
                'skill' => ['type' => 'string', 'enum' => array_map(fn (McpSkill $skill): string => $skill->name(), $this->skills), 'description' => OpenSkillToolPrompt::SKILL],
                'file' => ['type' => 'string', 'description' => OpenSkillToolPrompt::FILE],
            ],
            'required' => ['skill'],
        ];
    }

    /**
     * @return array{text: string, files?: list<string>}
     */
    public function handle(array $arguments): array
    {
        $skill = McpSkill::named($arguments['skill'] ?? '', $this->skills);
        $this->opened[] = $skill->name();

        if (filled($arguments['file'] ?? null)) {
            return ['text' => $skill->read($arguments['file'])];
        }

        return ['text' => $skill->read(McpSkill::INSTRUCTIONS), 'files' => $skill->guides()];
    }

    public function hasStartedLongTask(): bool
    {
        return array_any($this->skills, fn (McpSkill $skill): bool => $skill->isLongTask() && in_array($skill->name(), $this->opened, true));
    }

    public function timeoutSeconds(): int
    {
        return config('agent.mcp_tool_timeout');
    }

    public function retryAttempts(): int
    {
        return 1;
    }
}
