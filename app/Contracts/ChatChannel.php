<?php

namespace App\Contracts;

use App\DTOs\ChatTurnContext;

/**
 * Where a chat message comes from, and what a turn there is made of.
 */
interface ChatChannel
{
    /**
     * Prompt sections the assistant's prompt leaves out on this channel.
     *
     * @return list<string>
     */
    public function excludedSections(): array;

    /**
     * What goes into the prompt, in order.
     *
     * @return list<class-string<PromptContributor>>
     */
    public function promptContributors(): array;

    /**
     * Where the turn's tools come from, in order.
     *
     * @return list<class-string<ToolProvider>>
     */
    public function toolProviders(): array;

    /**
     * The slash commands this channel answers, in the order they're listed to the user.
     *
     * @return list<class-string<ChatCommand>>
     */
    public function commands(): array;

    /**
     * Whether a slash command the channel doesn't know is refused, or answered as a normal message.
     */
    public function rejectsUnknownCommands(): bool;

    /**
     * Whether replies keep their expression tags for the client to show,
     * or are stored and sent as plain text.
     */
    public function showsExpressions(): bool;

    /**
     * Whether replies can show where their statements come from.
     */
    public function showsSources(): bool;

    /**
     * Whether replies can be shown while they are written.
     */
    public function streamsReplies(): bool;

    /**
     * Whether a new conversation takes its title from its first message.
     */
    public function namesConversations(): bool;

    /**
     * The earlier messages sent with the turn.
     *
     * @return array<int, array<string, mixed>>
     */
    public function history(ChatTurnContext $turn): array;
}
