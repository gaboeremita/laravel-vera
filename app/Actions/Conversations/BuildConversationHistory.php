<?php

namespace App\Actions\Conversations;

use App\Enums\MessageSource;
use App\Models\Assistants\Assistant;
use App\Models\Conversations\Conversation;
use App\Models\Conversations\Message;
use App\Models\User;
use App\Prompts\AgentLoop\LeftOutResultPrompt;
use App\Services\AgentLoop\ToolResultText;
use App\Services\AgentLoop\Tools\Archives\SearchDocumentsTool;
use App\Services\AgentLoop\Tools\DeliverReportTool;
use App\Services\AgentLoop\Tools\OpenSkillTool;
use App\Services\LlmResponseTagParser;
use Illuminate\Support\Arr;
use Illuminate\Support\Collection;

/**
 * The previous messages of a conversation, read from storage, as the model
 * receives them on every path.
 */
class BuildConversationHistory
{
    public const CHAT_JUMP = 50;

    public const RESIDENT_JUMP = 30;

    private const int CHARACTERS_PER_TOKEN = 3;

    /**
     * Tools without a result id whose calls only read, so they can be repeated.
     */
    private const array REPEATABLE_TOOLS = [OpenSkillTool::NAME, SearchDocumentsTool::NAME];

    private const COLUMNS = ['id', 'role', 'content', 'discord_message_id', 'created_at', 'speaker_type', 'speaker_id'];

    public function __construct(private readonly LlmResponseTagParser $tagParser) {}

    /**
     * @return list<array{role: string, content: string}>
     */
    public function handle(Conversation $conversation, Assistant $assistant, ?int $excludeMessageId = null): array
    {
        return array_map(fn (Message $message) => $this->forChat($message, $assistant), $this->chatMessages($conversation, $excludeMessageId));
    }

    /**
     * The same messages, with the tools the assistant called between them and
     * what each one returned.
     *
     * @param  ?int  $contextSize  the tokens the model can read; old results make room for the rest once the history takes half of them
     * @return list<array<string, mixed>>
     */
    public function withToolCalls(Conversation $conversation, Assistant $assistant, ?int $excludeMessageId = null, ?int $contextSize = null): array
    {
        $messages = $this->chatMessages($conversation, $excludeMessageId);
        if ($messages === []) {
            return [];
        }

        $toolCalls = $conversation->messages()
            ->where('role', 'tool_call')
            ->where('id', '>', $messages[0]->id)
            ->get(['id', 'role', 'tool_calls']);

        $entries = collect($messages)
            ->concat($toolCalls)
            ->sortBy('id')
            ->flatMap(fn (Message $message) => $message->role === 'tool_call' ? $this->forToolCalls($message) : [$this->forChat($message, $assistant)])
            ->values();

        return $this->withOldResultsLeftOut($entries, $contextSize)->all();
    }

    /**
     * A Discord channel's history: this conversation merged with the other
     * assistants' conversations in the same channel, each message once.
     *
     * @return list<array{role: string, content: string}>
     */
    public function forDiscordChannel(Conversation $conversation, Assistant $assistant, User $owner, Message $trigger): array
    {
        $own = $this->stored($conversation, $trigger->id)
            ->map(fn (Message $message) => [...$this->forChat($message, $assistant), 'discord_message_id' => $message->discord_message_id, 'created_at' => $message->created_at]);

        $siblings = Conversation::query()
            ->whereMorphedTo('owner', $owner)
            ->where('discord_channel_id', $conversation->discord_channel_id)
            ->where('id', '!=', $conversation->id)
            ->with('counterpart')
            ->get()
            ->flatMap(fn (Conversation $sibling) => $this->stored($sibling)->map(fn (Message $message) => [
                'role' => 'user',
                'content' => $message->role === 'assistant' ? "{$sibling->counterpart->name}: {$message->content}" : $message->content,
                'discord_message_id' => $message->discord_message_id,
                'created_at' => $message->created_at,
            ]));

        $seenDiscordMessageIds = $trigger->discord_message_id !== null ? [$trigger->discord_message_id] : [];

        $messages = $own->concat($siblings)
            ->sortBy('created_at')
            ->filter(function (array $message) use (&$seenDiscordMessageIds): bool {
                if ($message['discord_message_id'] === null) {
                    return true;
                }

                if (in_array($message['discord_message_id'], $seenDiscordMessageIds, true)) {
                    return false;
                }

                $seenDiscordMessageIds[] = $message['discord_message_id'];

                return true;
            })
            ->map(fn (array $message) => ['role' => $message['role'], 'content' => $message['content']])
            ->values()
            ->all();

        return $this->window($messages, self::CHAT_JUMP);
    }

    /**
     * The messages of a conversation between two residents, for the caller to
     * map to each speaker's point of view.
     *
     * @return list<Message>
     */
    public function residentMessages(Conversation $conversation): array
    {
        return $this->window($this->stored($conversation)->all(), self::RESIDENT_JUMP);
    }

    /**
     * Keeps the messages from the current history start on. The start only moves
     * forward in jumps of $jump once the history reaches twice that, so between
     * jumps every turn begins with the same message and the provider can reuse it.
     *
     * @template T
     *
     * @param  list<T>  $items
     * @return list<T>
     */
    public function window(array $items, int $jump): array
    {
        return array_slice($items, $this->startAfterJumps(count($items), $jump));
    }

    private function startAfterJumps(int $length, int $jump): int
    {
        return intdiv(max(0, $length - $jump), $jump) * $jump;
    }

    /**
     * Puts a note in place of each old result that has one. Like the start of
     * the window, the point they are left out up to moves forward in jumps, so
     * between jumps every turn begins the same.
     *
     * @param  Collection<int, array<string, mixed>>  $entries
     * @return Collection<int, array<string, mixed>>
     */
    private function withOldResultsLeftOut(Collection $entries, ?int $contextSize): Collection
    {
        $length = fn (array $entry): int => mb_strlen((string) $entry['content']) + (isset($entry['tool_calls']) ? mb_strlen(json_encode($entry['tool_calls'], JSON_THROW_ON_ERROR)) : 0);
        $keptFrom = $contextSize === null ? 0 : $this->startAfterJumps($entries->sum($length), intdiv($contextSize * self::CHARACTERS_PER_TOKEN, 4));
        $read = 0;

        return $entries->map(function (array $entry) use ($length, $keptFrom, &$read): array {
            $isOld = $read < $keptFrom;
            $read += $length($entry);
            $note = $entry['note'] ?? null;

            return [
                ...Arr::except($entry, 'note'),
                ...($isOld && $note !== null && mb_strlen($note) < mb_strlen($entry['content']) ? ['content' => $note] : []),
            ];
        });
    }

    /**
     * @return list<Message>
     */
    private function chatMessages(Conversation $conversation, ?int $excludeMessageId): array
    {
        return $this->window($this->stored($conversation, $excludeMessageId)->all(), self::CHAT_JUMP);
    }

    /**
     * The messages the model reads back. Idle decisions shown in the chat stay out, since the resident's activity log
     * already carries them.
     *
     * @return Collection<int, Message>
     */
    private function stored(Conversation $conversation, ?int $excludeMessageId = null): Collection
    {
        return $conversation->messages()
            ->whereIn('role', ['user', 'assistant'])
            ->where(fn ($query) => $query->whereNull('source')->orWhere('source', MessageSource::Subagents))
            ->where(fn ($query) => $query
                ->where(fn ($withText) => $withText->whereNotNull('content')->where('content', '!=', ''))
                ->orWhereHas('video'))
            ->when($excludeMessageId !== null, fn ($query) => $query->where('id', '!=', $excludeMessageId))
            ->with('video')
            ->orderBy('id')
            ->get(self::COLUMNS)
            ->values();
    }

    /**
     * @return array{role: string, content: string}
     */
    private function forChat(Message $message, Assistant $assistant): array
    {
        $content = $message->role === 'assistant' ? $this->tagParser->parse($message->content ?? '', $assistant, keepsCharts: true)['content'] : $message->content;

        if ($message->video !== null) {
            $content = trim("{$content}\n{$message->video->historyNote()}");
        }

        return [
            'role' => $message->role,
            'content' => $content,
        ];
    }

    /**
     * Leaves out the calls that handed in a report, whose text is the reply that follows them.
     * A result the assistant can get again comes with the note that can stand in its place.
     *
     * @return list<array<string, mixed>>
     */
    private function forToolCalls(Message $message): array
    {
        return collect($message->tool_calls)->where('name', '!=', DeliverReportTool::NAME)->flatMap(fn (array $call) => [
            ['role' => 'assistant', 'content' => null, 'tool_calls' => [Arr::only($call, ['id', 'name', 'arguments'])]],
            ['role' => 'tool', 'tool_call_id' => $call['id'], 'content' => ToolResultText::of($call['error'] !== null ? ['error' => $call['error']] : $call['result']), 'note' => $this->noteInPlaceOf($call)],
        ])->all();
    }

    /**
     * @param  array{name: string, result: ?array<string, mixed>, error: ?string}  $call
     */
    private function noteInPlaceOf(array $call): ?string
    {
        $resultId = $call['result']['resultId'] ?? null;
        if ($resultId === null && ! in_array($call['name'], self::REPEATABLE_TOOLS, true)) {
            return null;
        }

        return ToolResultText::of([...($resultId === null ? [] : ['resultId' => $resultId]), 'note' => (new LeftOutResultPrompt($resultId))->text()]);
    }
}
