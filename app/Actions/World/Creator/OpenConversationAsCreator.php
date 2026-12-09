<?php

namespace App\Actions\World\Creator;

use App\Actions\AppendExpressionTags;
use App\Actions\BuildConversationHistory;
use App\Actions\ComposeChatRequest;
use App\Actions\World\Residents\AppendWorldConversationContext;
use App\Actions\World\Residents\BuildResidentWorldPrompt;
use App\Actions\World\Residents\ResolveResidentRegion;
use App\Directors\PromptDirector;
use App\Enums\TurnSection;
use App\Models\Assistants\AssistantUser;
use App\Models\Conversations\Conversation;
use App\Models\Conversations\Message;
use App\Models\World\Residents\WorldResident;
use App\Models\World\Sessions\WorldSession;
use App\Services\Chat\ChatModelRunner;
use App\Services\LlmProviders\LlmManager;
use App\Services\LlmResponseTagParser;

/**
 * The line a resident opens with when the creator sends them to talk to
 * another resident: written in character from their prompt, world context
 * and what the two of them said before, with the urge to go over told as
 * something that came from outside them.
 */
class OpenConversationAsCreator
{
    public function __construct(
        private readonly AppendExpressionTags $appendExpressionTags,
        private readonly AppendWorldConversationContext $appendWorldConversationContext,
        private readonly BuildConversationHistory $buildConversationHistory,
        private readonly ComposeChatRequest $composeChatRequest,
        private readonly ResolveResidentRegion $resolveResidentRegion,
        private readonly LlmResponseTagParser $tagParser,
        private readonly LlmManager $llmManager,
        private readonly ChatModelRunner $modelRunner,
    ) {}

    /**
     * @return array{line: string, expression: ?array<string, mixed>}
     */
    public function handle(WorldSession $session, WorldResident $starter, WorldResident $other): array
    {
        $starter->loadMissing('assistant');
        $other->loadMissing('assistant');
        $assistant = $starter->assistant;
        $assistantUser = AssistantUser::where('user_id', $session->worldUser->user_id)->where('assistant_id', $assistant->id)->firstOrFail();
        $userChat = Conversation::withResident($session, $starter);
        $region = $this->resolveResidentRegion->handle($session, $starter);

        $earlier = Conversation::between($assistant, $other->assistant)->where('world_session_id', $session->id)->first();

        $aiModel = $this->llmManager->resolveModelForAssistantUser($assistantUser);

        $director = (new PromptDirector($assistant->prompt))->withModelPrompts($aiModel);
        $this->appendWorldConversationContext->handle($director, $assistant, $region, null, $session, current: $earlier);
        $director->except(BuildResidentWorldPrompt::RESIDENT_TURN_EXCLUDED_SECTIONS);
        $this->appendExpressionTags->handle($director, $assistant);
        $director->withLongTermMemory($userChat);
        $director->addToTurn(TurnSection::CurrentState, 'what moves you', $this->urge($other->assistant->name));

        $history = $earlier === null ? [] : array_map(fn (Message $message) => $message->speaker_id === $assistant->id
            ? ['role' => 'assistant', 'content' => (string) $message->content]
            : ['role' => 'user', 'content' => "{$other->assistant->name}: {$message->content}"], $this->buildConversationHistory->residentMessages($earlier));

        $result = $this->modelRunner->run(
            $assistant,
            $aiModel,
            $this->composeChatRequest->handle($director->build(), $history, null),
            $userChat,
        );

        $parsed = $this->tagParser->parse($result->content, $assistant);

        return [
            'line' => $this->tagParser->stripStrayTags($parsed['content']),
            'expression' => Message::expressionFrom($parsed, null, $this->tagParser->strayTags($parsed['content'])),
        ];
    }

    private function urge(string $otherName): string
    {
        return "Something outside you has just moved you to go over to {$otherName} and start talking with them; the urge arrived on its own, as if someone had placed it in you. Reply with the first thing you say to {$otherName} when you reach them, in your own voice: one to three sentences, with any action in asterisks. Let a trace of that outside pull show if it fits who you are. If you have talked before, pick up from where you left off.";
    }
}
