<?php

namespace App\Services\Chat\Channels;

use App\Actions\Conversations\BuildConversationHistory;
use App\Contracts\ChatChannel;
use App\DTOs\ChatTurnContext;
use App\Services\Chat\Commands\ChangeBackgroundCommand;
use App\Services\Chat\Commands\CreateImageCommand;
use App\Services\Chat\Commands\CreateVideoCommand;
use App\Services\Chat\Commands\SendVoiceMessageCommand;
use App\Services\Chat\Prompt\CurrentDatePrompt;
use App\Services\Chat\Prompt\ExpressionTagsPrompt;
use App\Services\Chat\Prompt\LongTermMemoryPrompt;
use App\Services\Chat\Prompt\McpServersPrompt;
use App\Services\Chat\Prompt\RetrievalPrompt;
use App\Services\Chat\Prompt\SentimentsPrompt;
use App\Services\Chat\Prompt\SpokenReplyPrompt;
use App\Services\Chat\Prompt\World\WorldActivitiesPrompt;
use App\Services\Chat\Prompt\World\WorldFactsPrompt;
use App\Services\Chat\Prompt\World\WorldInventoryPrompt;
use App\Services\Chat\Prompt\World\WorldQuestsPrompt;
use App\Services\Chat\Prompt\World\WorldScenePrompt;
use App\Services\Chat\Tools\AgentModeTools;
use App\Services\Chat\Tools\McpTools;
use App\Services\Chat\Tools\SentimentTools;
use App\Services\Chat\Tools\World\WorldFactTools;
use App\Services\Chat\Tools\World\WorldInventoryTools;
use App\Services\Chat\Tools\World\WorldNavigationTools;
use App\Services\Chat\Tools\World\WorldQuestTools;

/**
 * The app's own chat, in and out of worlds.
 */
class WebChat implements ChatChannel
{
    public function __construct(private readonly BuildConversationHistory $buildConversationHistory) {}

    public function excludedSections(): array
    {
        return ['opening_message'];
    }

    public function promptContributors(): array
    {
        return [
            SpokenReplyPrompt::class,
            WorldScenePrompt::class,
            ExpressionTagsPrompt::class,
            RetrievalPrompt::class,
            LongTermMemoryPrompt::class,
            CurrentDatePrompt::class,
            McpServersPrompt::class,
            WorldInventoryPrompt::class,
            WorldActivitiesPrompt::class,
            WorldFactsPrompt::class,
            WorldQuestsPrompt::class,
            SentimentsPrompt::class,
        ];
    }

    public function toolProviders(): array
    {
        return [
            AgentModeTools::class,
            McpTools::class,
            WorldNavigationTools::class,
            WorldInventoryTools::class,
            WorldFactTools::class,
            WorldQuestTools::class,
            SentimentTools::class,
        ];
    }

    public function commands(): array
    {
        return [CreateImageCommand::class, CreateVideoCommand::class, ChangeBackgroundCommand::class, SendVoiceMessageCommand::class];
    }

    public function rejectsUnknownCommands(): bool
    {
        return true;
    }

    public function showsExpressions(): bool
    {
        return true;
    }

    public function namesConversations(): bool
    {
        return false;
    }

    public function history(ChatTurnContext $turn): array
    {
        return $this->buildConversationHistory->handle($turn->conversation(), $turn->assistant, $turn->userMessage->id);
    }
}
