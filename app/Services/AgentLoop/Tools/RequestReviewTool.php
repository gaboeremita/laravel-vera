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
    /**
     * @param  Message  $question  the user's message being answered
     * @param  AiModel  $aiModel  the assistant's own model
     */
    public function __construct(
        private readonly StartSubagents $startSubagents,
        private readonly Message $question,
        private readonly AiModel $aiModel,
    ) {}

    public function name(): string
    {
        return 'request_review';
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
            ],
            'required' => ['message', 'question', 'draft'],
        ];
    }

    protected function rules(): array
    {
        return [
            'question' => ['required', 'string'],
            'draft' => ['required', 'string'],
        ];
    }

    protected function start(array $arguments): string
    {
        return $this->startSubagents->handle($this->question, SubagentKind::Reviewer, [[
            'title' => 'Review of the answer',
            'task' => (new ReviewTaskPrompt($arguments['question'], $arguments['draft']))->text(),
            'aiModelId' => $this->aiModel->id,
        ]]);
    }
}
