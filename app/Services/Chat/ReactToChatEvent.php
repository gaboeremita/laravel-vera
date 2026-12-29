<?php

namespace App\Services\Chat;

use App\Actions\Archives\RetrieveArchiveEntries;
use App\Actions\Assistants\AppendExpressionTags;
use App\Actions\Conversations\BuildConversationHistory;
use App\Actions\Conversations\ComposeChatRequest;
use App\Directors\PromptDirector;
use App\DTOs\ChatReaction;
use App\DTOs\IncomingChatMessage;
use App\Enums\TurnSection;
use App\Models\Conversations\Message;
use App\Services\LlmProviders\LlmManager;
use App\Services\LlmResponseTagParser;

class ReactToChatEvent
{
    public function __construct(
        private readonly AppendExpressionTags $appendExpressionTags,
        private readonly BuildConversationHistory $buildConversationHistory,
        private readonly ComposeChatRequest $composeChatRequest,
        private readonly ChatModelRunner $modelRunner,
        private readonly LlmManager $llmManager,
        private readonly LlmResponseTagParser $tagParser,
        private readonly RetrieveArchiveEntries $retrieveArchiveEntries,
        private readonly StoreAssistantReply $storeAssistantReply,
    ) {}

    /**
     * Gets and stores the assistant's in-character reaction to something that
     * just happened in the chat, such as an image they generated, with the same
     * persona and expression context as a normal reply.
     *
     * @param  string  $retrievalQuery  what to look up in the assistant's archive
     * @param  string  $whatHappened  the event, as the assistant is told about it
     */
    public function handle(IncomingChatMessage $incoming, string $retrievalQuery, string $whatHappened): ChatReaction
    {
        $assistant = $incoming->assistantUser->assistant;
        $conversation = $incoming->conversation;
        $aiModel = $this->llmManager->selectedModel($incoming->assistantUser);

        $director = (new PromptDirector($assistant->prompt))
            ->except(['opening_message', 'voice mode'])
            ->withModelPrompts($aiModel);
        if ($incoming->channel->showsExpressions()) {
            $this->appendExpressionTags->handle($director, $assistant);
        } else {
            $director->except(['emotion tags', 'pose tags']);
        }

        $director->withRetrieval($this->retrieveArchiveEntries->handle($assistant, $retrievalQuery));
        $director->withLongTermMemory($conversation);
        $director->addToTurn(TurnSection::CurrentState, 'what just happened', $whatHappened);

        $history = $this->buildConversationHistory->handle($conversation, $assistant);
        $currentMessage = array_pop($history);

        $result = $this->modelRunner->run(
            $assistant,
            $aiModel,
            $this->composeChatRequest->handle($director->build(), $history, $currentMessage),
            $conversation,
        );

        $parsed = $this->tagParser->parse($result->content, $assistant);

        $message = $this->storeAssistantReply->handle($conversation, [
            'content' => $parsed['content'],
            'expression' => Message::expressionFrom($parsed),
            'usage' => $result->usage,
        ]);

        return new ChatReaction($message, ['emotion' => $parsed['emotion'], 'intimate' => $parsed['intimate'], 'pose' => $parsed['pose']]);
    }
}
