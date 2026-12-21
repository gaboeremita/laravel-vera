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
 * Lets an agent hand work to subagents. Each message of the user gets one round
 * of them and one review, so the turns an assistant takes on their own end.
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
        $review = new RequestReviewTool($this->startSubagents, $question, $turn->aiModel);

        return match ($continuation?->kind) {
            null => [new StartSubagentsTool($this->startSubagents, $question, $turn->aiModel, $this->llmManager->easyTasksModel($turn->message->assistantUser)), $review],
            SubagentKind::Researcher => [$review],
            SubagentKind::Reviewer => [],
        };
    }
}
