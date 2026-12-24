<?php

namespace App\Services\Chat;

use App\Contracts\ChatCommand;
use App\DTOs\ChatTurnReply;
use App\DTOs\IncomingChatMessage;
use App\Exceptions\ChatTurnRejected;
use App\Exceptions\ProviderFailed;
use App\Models\Conversations\Conversation;
use App\Services\Chat\Commands\SkillCommands;
use Illuminate\Contracts\Container\Container;

/**
 * Answers a message from any channel: with the slash command it starts with,
 * or with a normal chat turn.
 */
class ChatMessageHandler
{
    public function __construct(
        private readonly Container $container,
        private readonly ChatTurnRunner $chatTurnRunner,
        private readonly SkillCommands $skillCommands,
    ) {}

    /**
     * @throws ChatTurnRejected
     * @throws ProviderFailed
     */
    public function handle(IncomingChatMessage $message): ChatTurnReply
    {
        $reply = $this->answer($message);

        $conversation = $message->conversation;
        if ($message->channel->namesConversations() && $conversation->title === Conversation::NEW_TITLE) {
            $conversation->update(['title' => str($reply->userContent ?? '')->limit(50)->toString()]);
        }

        return $reply;
    }

    private function answer(IncomingChatMessage $message): ChatTurnReply
    {
        $content = trim($message->content);
        if (! preg_match('/^\/[^\s\/]+/', $content, $match)) {
            return $this->chatTurnRunner->run($message);
        }

        $commands = [
            ...array_map(fn (string $command): ChatCommand => $this->container->make($command), $message->channel->commands()),
            ...$this->skillCommands->for($message),
        ];
        foreach ($commands as $command) {
            if (strcasecmp($command->name(), $match[0]) === 0) {
                return $command->handle($message, trim(substr($content, strlen($match[0]))));
            }
        }

        if ($message->channel->rejectsUnknownCommands()) {
            $names = implode(', ', array_map(fn (ChatCommand $command) => $command->name(), $commands));

            throw new ChatTurnRejected("Unknown command {$match[0]}. Available commands: {$names}.");
        }

        return $this->chatTurnRunner->run($message);
    }
}
