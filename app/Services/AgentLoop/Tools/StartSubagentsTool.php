<?php

namespace App\Services\AgentLoop\Tools;

use App\Actions\Subagents\StartSubagents;
use App\Enums\SubagentKind;
use App\Models\Ai\AiModel;
use App\Models\Conversations\Message;
use App\Prompts\Subagents\ResearchTaskPrompt;
use App\Prompts\Subagents\StartSubagentsToolPrompt;

class StartSubagentsTool extends SubagentTool
{
    public const string NAME = 'start_subagents';

    /**
     * @param  Message  $question  the user's message being answered
     * @param  AiModel  $aiModel  the assistant's own model
     * @param  ?AiModel  $easyTasksModel  the one for easy tasks, when the user picked one
     * @param  int  $remaining  how many more the question can have
     */
    public function __construct(
        private readonly StartSubagents $startSubagents,
        private readonly Message $question,
        private readonly AiModel $aiModel,
        private readonly ?AiModel $easyTasksModel,
        private readonly int $remaining,
    ) {}

    public function name(): string
    {
        return self::NAME;
    }

    public function description(): string
    {
        return (new StartSubagentsToolPrompt)->text();
    }

    public function parameters(): array
    {
        return [
            'type' => 'object',
            'properties' => [
                'message' => ['type' => 'string', 'description' => StartSubagentsToolPrompt::MESSAGE],
                'tasks' => [
                    'type' => 'array',
                    'description' => StartSubagentsToolPrompt::TASKS,
                    'maxItems' => $this->remaining,
                    'items' => [
                        'type' => 'object',
                        'properties' => [
                            'title' => ['type' => 'string', 'description' => StartSubagentsToolPrompt::TITLE],
                            'goal' => ['type' => 'string', 'description' => StartSubagentsToolPrompt::GOAL],
                            'expected_result' => ['type' => 'string', 'description' => StartSubagentsToolPrompt::EXPECTED_RESULT],
                            'data' => ['type' => 'string', 'description' => StartSubagentsToolPrompt::DATA],
                            'limits' => ['type' => 'string', 'description' => StartSubagentsToolPrompt::LIMITS],
                            ...($this->easyTasksModel === null ? [] : ['easy' => ['type' => 'boolean', 'description' => StartSubagentsToolPrompt::EASY]]),
                        ],
                        'required' => ['title', 'goal', 'expected_result', 'data', 'limits', ...($this->easyTasksModel === null ? [] : ['easy'])],
                    ],
                ],
            ],
            'required' => ['message', 'tasks'],
        ];
    }

    protected function rules(): array
    {
        return [
            'tasks' => ['required', 'list', "max:{$this->remaining}"],
            'tasks.*.title' => ['required', 'string'],
            'tasks.*.goal' => ['required', 'string'],
            'tasks.*.expected_result' => ['required', 'string'],
            'tasks.*.data' => ['required', 'string'],
            'tasks.*.limits' => ['required', 'string'],
            'tasks.*.easy' => ['boolean'],
        ];
    }

    protected function start(array $arguments): string
    {
        return $this->startSubagents->handle($this->question, SubagentKind::Researcher, array_map(fn (array $task): array => [
            'title' => $task['title'],
            'task' => (new ResearchTaskPrompt($task['goal'], $task['expected_result'], $task['data'], $task['limits']))->text(),
            'aiModelId' => (($task['easy'] ?? false) ? $this->easyTasksModel ?? $this->aiModel : $this->aiModel)->id,
        ], $arguments['tasks']));
    }
}
