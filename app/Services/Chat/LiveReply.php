<?php

namespace App\Services\Chat;

use App\Contracts\AgentTool;
use App\Contracts\GivesWholeReply;
use App\Contracts\HearsAnswer;
use App\DTOs\ChatTurnContext;
use App\DTOs\MarkedMessage;
use App\Enums\LiveText;
use App\Events\ReplyStreamed;
use App\Helpers\ShortId;
use App\Models\Conversations\Conversation;
use Carbon\CarbonInterface;
use Throwable;

/**
 * Shows the user what the assistant is writing, a piece at a time. A reply can
 * take several answers of the model, with tool calls between them.
 */
final class LiveReply implements HearsAnswer
{
    private const int MILLISECONDS_BETWEEN_PIECES = 150;

    /**
     * Keeps a piece within the 10,000 bytes Reverb takes, whatever its alphabet.
     */
    private const int CHARACTERS_PER_PIECE = 600;

    private const string UNCLOSED_BRACKET = '/[\[⟦][^\]⟧\r\n]*\z/u';

    private const string FIRST_WORD = '/^(?:\[[^\]]*\]|[^\[\p{L}\p{N}])*[\p{L}\p{N}]/u';

    private readonly string $id;

    private int $position = 0;

    private ?CarbonInterface $nextPieceAt = null;

    /** @var array<value-of<LiveText>, string> */
    private array $waiting = [];

    /** @var array<value-of<LiveText>, true> what the user has seen some of */
    private array $shown = [];

    private string $answer = '';

    private bool $hasOpened = false;

    private bool $isHandedIn = false;

    private bool $isBroken = false;

    /**
     * @param  list<LiveText>  $kinds  what the user wants to see
     * @param  list<GivesWholeReply>  $closingTools  each checks the replies that belong to it before the user reads them
     */
    public function __construct(
        private readonly Conversation $conversation,
        private readonly array $kinds,
        private readonly array $closingTools = [],
        private readonly ?MarkedMessage $marked = null,
    ) {
        $this->id = ShortId::make();
    }

    /**
     * @param  AgentTool[]  $tools
     */
    public static function for(ChatTurnContext $turn, array $tools, ?MarkedMessage $marked): ?self
    {
        $kinds = $turn->liveTexts();

        return $kinds === [] ? null : new self($turn->conversation(), $kinds, array_values(array_filter($tools, fn (AgentTool $tool): bool => $tool instanceof GivesWholeReply)), $marked);
    }

    public function answerStarts(): void
    {
        $this->waiting = [];
        $this->answer = '';
        $this->hasOpened = false;
        $this->isHandedIn = false;
    }

    public function hearThinking(string $text): void
    {
        $this->hear(LiveText::Thinking, $text);
    }

    public function hearReply(string $text): void
    {
        $this->answer .= $text;
        $this->hear(LiveText::Reply, $text);
    }

    public function answerEnds(): void
    {
        $this->show(isEnd: true);
    }

    private function hear(LiveText $kind, string $text): void
    {
        if (! in_array($kind, $this->kinds, true)) {
            return;
        }

        $this->waiting[$kind->value] ??= isset($this->shown[$kind->value]) ? "\n\n" : '';
        $this->waiting[$kind->value] .= $text;

        if ($this->nextPieceAt === null || $this->nextPieceAt->isPast()) {
            $this->show();
        }
    }

    private function show(bool $isEnd = false): void
    {
        $this->nextPieceAt = now()->addMilliseconds(self::MILLISECONDS_BETWEEN_PIECES);

        foreach ($this->kinds as $kind) {
            $waiting = $this->waiting[$kind->value] ?? '';
            $ready = $kind === LiveText::Reply ? $this->readyReply($waiting, $isEnd) : $waiting;

            if ($ready !== '') {
                $this->waiting[$kind->value] = substr($waiting, strlen($ready));
                $this->send($kind, $ready);
            }
        }
    }

    /**
     * The part of the reply that can be shown: up to a tag, mark or placeholder that is
     * still being written, and nothing until its first word tells whether a tool hands it in.
     */
    private function readyReply(string $waiting, bool $isEnd): string
    {
        if (! $this->hasOpened) {
            $this->hasOpened = $isEnd || preg_match(self::FIRST_WORD, $this->answer) === 1;
            $this->isHandedIn = $this->hasOpened && array_any($this->closingTools, fn (GivesWholeReply $tool): bool => $tool->argumentsFor($this->answer) !== null);
        }

        return match (true) {
            ! $this->hasOpened, $this->isHandedIn => '',
            $isEnd => $waiting,
            default => preg_replace(self::UNCLOSED_BRACKET, '', $waiting),
        };
    }

    private function send(LiveText $kind, string $text): void
    {
        $this->shown[$kind->value] = true;
        $text = $kind === LiveText::Reply ? $this->marked?->restore($text) ?? $text : $text;

        foreach (mb_str_split($text, self::CHARACTERS_PER_PIECE) as $piece) {
            if ($this->isBroken) {
                return;
            }

            try {
                ReplyStreamed::dispatch($this->conversation, $this->id, $this->position++, $kind, $piece);
            } catch (Throwable $e) {
                // The user still gets the complete reply, so one report is enough.
                report($e);
                $this->isBroken = true;
            }
        }
    }
}
