<?php

namespace App\Services\Chat\Tools;

use App\Actions\Subagents\StartSubagents;
use App\Contracts\ToolProvider;
use App\DTOs\ChatTurnContext;
use App\Enums\AssistantMode;
use App\Enums\SubagentKind;
use App\Services\AgentLoop\Tools\RequestReviewTool;
use App\Services\AgentLoop\Tools\StartSubagentsTool;
use App\Services\LlmProviders\LlmManager;

/**
 * Lets an agent hand work to subagents, in as many rounds as the question needs
 * while the maximum for one message of the user allows it. A question gets one
 * review, so the turns an assistant takes on their own end.
 */
class SubagentTools implements ToolProvider
{
    public function __construct(
        private readonly StartSubagents $startSubagents,
        private readonly LlmManager $llmManager,
    ) {}

    public function tools(ChatTurnContext $turn): array
    {
        if ($turn->assistant->mode !== AssistantMode::Agent || ! $turn->supportsTools() || $turn->world() !== null) {
            return [];
        }

        $continuation = $turn->message->continuation;
        $question = $continuation?->question ?? $turn->userMessage;
        $remaining = config('agent.max_subagents') - $question->subagents()->where('kind', SubagentKind::Researcher)->count();

        $isReviewed = $question->subagents()->where('kind', SubagentKind::Reviewer)->exists();

        return [
            ...($remaining > 0 ? [new StartSubagentsTool($this->startSubagents, $question, $this->llmManager->subagentsModel($turn->message->assistantUser) ?? $turn->aiModel, $remaining)] : []),
            ...($isReviewed ? [] : [new RequestReviewTool($this->startSubagents, $question, $this->llmManager->reviewerModel($turn->message->assistantUser) ?? $turn->aiModel)]),
        ];
    }
}
