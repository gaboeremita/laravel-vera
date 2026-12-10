<?php

namespace App\Actions;

use App\Actions\Archives\RetrieveArchiveEntries;
use App\Actions\Conversations\BuildConversationHistory;
use App\Directors\PromptDirector;
use App\Models\Ai\ProviderModel;
use App\Models\Assistants\AssistantUser;
use App\Models\Conversations\Conversation;

class ComposeGenerationRequest
{
    private const HISTORY_LIMIT = 20;

    private const SECTIONS_FOR_REPLIES = ['emotion tags', 'secret trigger', 'creator mode', 'voice mode', 'OOC mode', 'image handling', 'style rules'];

    public function __construct(
        private readonly BuildConversationHistory $buildConversationHistory,
        private readonly RetrieveArchiveEntries $retrieveArchiveEntries,
    ) {}

    /**
     * The messages that have the LLM write what an image or video model will
     * draw: who the assistant is, the latest messages, then the task with the
     * user's request.
     *
     * @param  ?ProviderModel  $model  the image or video model, when what the user wrote for it and its provider applies
     * @return list<array{role: string, content: string}>
     */
    public function handle(AssistantUser $assistantUser, Conversation $conversation, string $task, string $request, ?ProviderModel $model = null): array
    {
        $history = $this->buildConversationHistory->handle($conversation, $assistantUser->assistant);

        return [
            ['role' => 'system', 'content' => $this->systemPrompt($assistantUser, $conversation, $request, $model)],
            ...array_slice($history, -self::HISTORY_LIMIT),
            ['role' => 'user', 'content' => "{$task}\n\nRequest: {$request}"],
        ];
    }

    private function systemPrompt(AssistantUser $assistantUser, Conversation $conversation, string $request, ?ProviderModel $model): string
    {
        $assistant = $assistantUser->assistant;
        $director = (new PromptDirector($assistant->prompt))
            ->except(self::SECTIONS_FOR_REPLIES)
            ->withLongTermMemory($conversation)
            ->withRetrieval($this->retrieveArchiveEntries->handle($assistant, $request));

        $instructions = array_filter([$model?->provider?->prompt, $model?->prompt], filled(...));
        if ($instructions !== []) {
            $director->append('generation instructions', implode("\n\n", $instructions));
        }

        return $director->build()->fullText();
    }
}
