<?php

namespace App\Services\Chat\Channels;

use App\Actions\Conversations\BuildConversationHistory;
use App\Contracts\ChatChannel;
use App\DTOs\ChatTurnContext;
use App\Services\Chat\Commands\CreateImageCommand;
use App\Services\Chat\Commands\CreateVideoCommand;
use App\Services\Chat\Commands\SendVoiceMessageCommand;
use App\Services\Chat\Prompt\DiscordEnvironmentPrompt;
use App\Services\Chat\Prompt\ExpressionTagsPrompt;
use App\Services\Chat\Prompt\LongTermMemoryPrompt;
use App\Services\Chat\Prompt\RetrievalPrompt;
use App\Services\Chat\Prompt\SentimentsPrompt;
use App\Services\Chat\Prompt\SpokenReplyPrompt;
use App\Services\Chat\Prompt\World\WorldScenePrompt;
use App\Services\Chat\Tools\SentimentTools;

/**
 * Discord servers and DMs, where other people can read and write along.
 */
class DiscordChat implements ChatChannel
{
    public function __construct(private readonly BuildConversationHistory $buildConversationHistory) {}

    public function excludedSections(): array
    {
        return ['opening_message', 'secret trigger', 'creator mode'];
    }

    public function promptContributors(): array
    {
        return [
            SpokenReplyPrompt::class,
            ExpressionTagsPrompt::class,
            RetrievalPrompt::class,
            LongTermMemoryPrompt::class,
            DiscordEnvironmentPrompt::class,
            WorldScenePrompt::class,
            SentimentsPrompt::class,
        ];
    }

    public function toolProviders(): array
    {
        return [SentimentTools::class];
    }

    public function commands(): array
    {
        return [CreateImageCommand::class, CreateVideoCommand::class, SendVoiceMessageCommand::class];
    }

    public function rejectsUnknownCommands(): bool
    {
        return false;
    }

    public function showsExpressions(): bool
    {
        return false;
    }

    public function showsSources(): bool
    {
        return false;
    }

    public function streamsReplies(): bool
    {
        return false;
    }

    public function namesConversations(): bool
    {
        return true;
    }

    public function history(ChatTurnContext $turn): array
    {
        return $this->buildConversationHistory->forDiscordChannel($turn->conversation(), $turn->assistant, $turn->message->assistantUser->user, $turn->userMessage);
    }
}
