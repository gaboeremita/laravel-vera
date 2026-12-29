<?php

namespace App\Services\Chat;

use App\Actions\Conversations\ComposeChatRequest;
use App\Actions\Reports\RequestReportExport;
use App\Actions\TermRules\MarkTermRules;
use App\Actions\Voice\SynthesizeSpeech;
use App\Contracts\SteerableTtsProvider;
use App\DTOs\ChatTurnContext;
use App\DTOs\ChatTurnReply;
use App\DTOs\IncomingChatMessage;
use App\DTOs\RunAllowance;
use App\DTOs\SynthesizedSpeech;
use App\Enums\ReplyDelivery;
use App\Enums\TurnMode;
use App\Models\Assistants\Sentiment;
use App\Models\Conversations\Message;
use App\Services\Chat\Channels\WebChat;
use App\Services\Chat\Prompt\ChatPromptBuilder;
use App\Services\Chat\Tools\ChatToolset;
use App\Services\LlmProviders\LlmManager;
use App\Services\LlmResponseTagParser;
use App\Services\TtsProviders\TtsManager;
use Illuminate\Contracts\Container\Container;
use Throwable;

/**
 * A normal chat turn: the assistant answers the message in character, with
 * the prompt and tools the channel gives them.
 */
class ChatTurnRunner
{
    public function __construct(
        private readonly Container $container,
        private readonly StoreUserMessage $storeUserMessage,
        private readonly ChatPromptBuilder $promptBuilder,
        private readonly ComposeChatRequest $composeChatRequest,
        private readonly MarkTermRules $markTermRules,
        private readonly ChatModelRunner $modelRunner,
        private readonly StoreAssistantReply $storeAssistantReply,
        private readonly LlmManager $llmManager,
        private readonly TtsManager $ttsManager,
        private readonly LlmResponseTagParser $tagParser,
        private readonly SynthesizeSpeech $synthesizeSpeech,
        private readonly RequestReportExport $reportExports,
    ) {}

    public function run(IncomingChatMessage $message, ?Message $userMessage = null): ChatTurnReply
    {
        $turn = $this->resolve($message, $userMessage ?? $this->storeUserMessage->handle($message));
        $layout = $this->promptBuilder->build($turn);
        $toolset = ChatToolset::gather($turn, $this->container);

        $marked = $this->markTermRules->forAssistant($turn->assistant, $message->content);
        $result = $this->modelRunner->run(
            $turn->assistant,
            $turn->aiModel,
            $this->composeChatRequest->handle($layout, $message->channel->history($turn), [
                'role' => 'user',
                'content' => $message->authorPrefix.($marked?->text ?? $message->content),
                ...($message->images !== [] ? ['images' => $message->images] : []),
            ]),
            $message->conversation,
            $toolset->tools,
            new RunAllowance(isLongTask: $message->continuation !== null, deadline: $message->continuation?->deadline),
            $message->openingCall,
            LiveReply::for($turn, $toolset->tools, $marked),
        );

        $content = $marked?->restore($result->content) ?? $result->content;
        $ttsInstructions = $turn->tts instanceof SteerableTtsProvider ? $turn->tts->speakingInstructions($content) : null;

        $parsed = $this->tagParser->parse($content, $turn->assistant);
        $showsExpressions = $message->channel->showsExpressions();
        $action = $toolset->chosenAction();

        $incomplete = $result->limitReached === null
            ? ''
            : "\n\n*Stopped after using {$result->limitReached->used(count($result->toolCalls))}. This answer is incomplete. Send a message to continue.*";

        $reply = $this->storeAssistantReply->handle($message->conversation, [
            'content' => ($showsExpressions ? $content : $parsed['content']).$incomplete,
            'thinking' => $result->thinking,
            'tool_calls' => $result->toolCalls,
            'usage' => $result->usage,
            'limit_reached' => $result->limitReached,
            'expression' => Message::expressionFrom($showsExpressions ? $parsed : ['emotion' => 'neutral', ...array_filter($parsed, fn (mixed $value) => $value !== null)], $action),
        ]);

        $outcome = $toolset->outcome($turn, $content);
        $supportsReportExports = $message->channel instanceof WebChat && $turn->world() === null;
        $reportExport = $supportsReportExports
            ? $this->reportExports->complete($turn->reportQuestion(), $reply)
            : null;
        [$speech, $speechError] = $this->speak($turn, $parsed['content'], $ttsInstructions);

        return new ChatTurnReply(
            $message->conversation,
            $reply->content,
            userContent: $turn->userMessage->content,
            thinking: $result->thinking,
            expression: $showsExpressions ? null : ['emotion' => $parsed['emotion'] ?? 'neutral', 'intimate' => $parsed['intimate'], 'pose' => $parsed['pose']],
            ttsInstructions: $ttsInstructions,
            toolCalls: $result->toolCalls,
            usage: $result->usage,
            systemPrompt: $layout->fullText(),
            action: $action,
            speech: $speech,
            speechError: $speechError,
            details: [
                ...$outcome,
                ...($reportExport !== null ? ['userMessageId' => $turn->userMessage->id, 'reportExport' => $reportExport->payload()] : []),
                ...($supportsReportExports && $reply->isDeliveredReport() ? ['assistantMessageId' => $reply->id] : []),
                'limit_reached' => $result->limitReached,
                ...($marked !== null && $marked->matches !== [] && $turn->assistant->termRuleSettings()['highlightMissing'] ? ['missingTerms' => $marked->missingTerms($content)] : []),
            ],
        );
    }

    private function resolve(IncomingChatMessage $message, Message $userMessage): ChatTurnContext
    {
        $voiceModel = $message->delivery->isSpoken() ? $this->ttsManager->selectedModel($message->assistantUser) : null;

        return new ChatTurnContext(
            $message,
            $userMessage,
            $userMessage->image,
            $this->llmManager->selectedModel($message->assistantUser),
            $this->turnMode($message),
            $voiceModel,
            $voiceModel !== null ? $this->ttsManager->forModel($voiceModel) : null,
            $this->sentiment($message),
        );
    }

    private function turnMode(IncomingChatMessage $message): TurnMode
    {
        return match (true) {
            $message->world?->creatorTurn === true => TurnMode::Creator,
            $this->tagParser->hasOutOfCharacter($message->content) => TurnMode::OocTurn,
            default => TurnMode::InCharacter,
        };
    }

    /**
     * How the assistant feels about the user: per world session in a world that
     * defines sentiments, per conversation outside worlds.
     */
    private function sentiment(IncomingChatMessage $message): ?Sentiment
    {
        $world = $message->world;
        $resident = $world?->resident;

        return match (true) {
            $resident !== null && $world->world->sentimentNames() !== [] => Sentiment::inSession($world->session, $resident),
            $world === null && $message->assistantUser->assistant->sentimentNames() !== [] => Sentiment::of($message->conversation),
            default => null,
        };
    }

    /**
     * Voice messages come with the reply's audio, or with why there is none.
     *
     * @return array{0: ?SynthesizedSpeech, 1: ?string}
     */
    private function speak(ChatTurnContext $turn, string $reply, ?string $instructions): array
    {
        if ($turn->message->delivery !== ReplyDelivery::VoiceMessage || ! $turn->assistant->body->speaks()) {
            return [null, null];
        }

        try {
            return [$this->synthesizeSpeech->reply($turn->message->assistantUser, $reply, $instructions), null];
        } catch (Throwable $e) {
            report($e);

            return [null, 'Voice synthesis failed — sent as text instead.'];
        }
    }
}
