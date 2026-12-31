<?php

namespace App\Services\AgentLoop\Tools;

use App\Actions\Subagents\StartSubagents;
use App\Enums\SubagentKind;
use App\Models\Ai\AiModel;
use App\Models\Conversations\Message;
use App\Prompts\Subagents\RequestReviewToolPrompt;
use App\Prompts\Subagents\ReviewTaskPrompt;

class RequestReviewTool extends SubagentTool
{
    public const string NAME = 'request_review';

    /**
     * @param  Message  $question  the user's message being answered
     * @param  AiModel  $aiModel  the model the reviewer runs on
     */
    public function __construct(
        private readonly StartSubagents $startSubagents,
        private readonly Message $question,
        private readonly AiModel $aiModel,
    ) {}

    public function name(): string
    {
        return self::NAME;
    }

    public function description(): string
    {
        return (new RequestReviewToolPrompt)->text();
    }

    public function parameters(): array
    {
        return [
            'type' => 'object',
            'properties' => [
                'message' => ['type' => 'string', 'description' => RequestReviewToolPrompt::MESSAGE],
                'question' => ['type' => 'string', 'description' => RequestReviewToolPrompt::QUESTION],
                'draft' => ['type' => 'string', 'description' => RequestReviewToolPrompt::DRAFT],
                'method' => ['type' => 'string', 'description' => RequestReviewToolPrompt::METHOD],
            ],
            'required' => ['message', 'question', 'draft'],
        ];
    }

    protected function rules(): array
    {
        return [
            'question' => ['required', 'string'],
            'draft' => ['required', 'string'],
            'method' => ['nullable', 'string'],
        ];
    }

    protected function start(array $arguments): string
    {
        return $this->startSubagents->handle($this->question, SubagentKind::Reviewer, [[
            'title' => 'Review of the answer',
            'task' => (new ReviewTaskPrompt($arguments['question'], $arguments['draft'], $arguments['method'] ?? null))->text(),
            'aiModelId' => $this->aiModel->id,
        ]]);
    }
}
