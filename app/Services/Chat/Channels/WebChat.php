<?php

namespace App\Services\Chat\Channels;

use App\Actions\Conversations\BuildConversationHistory;
use App\Contracts\ChatChannel;
use App\DTOs\ChatTurnContext;
use App\Enums\AssistantMode;
use App\Services\Chat\Commands\ChangeBackgroundCommand;
use App\Services\Chat\Commands\CreateImageCommand;
use App\Services\Chat\Commands\CreateVideoCommand;
use App\Services\Chat\Commands\ExportPdfCommand;
use App\Services\Chat\Commands\SendVoiceMessageCommand;
use App\Services\Chat\Prompt\CurrentDatePrompt;
use App\Services\Chat\Prompt\ExpressionTagsPrompt;
use App\Services\Chat\Prompt\LongTermMemoryPrompt;
use App\Services\Chat\Prompt\McpServersPrompt;
use App\Services\Chat\Prompt\RetrievalPrompt;
use App\Services\Chat\Prompt\SentimentsPrompt;
use App\Services\Chat\Prompt\SourcesPrompt;
use App\Services\Chat\Prompt\SpokenReplyPrompt;
use App\Services\Chat\Prompt\World\WorldActivitiesPrompt;
use App\Services\Chat\Prompt\World\WorldFactsPrompt;
use App\Services\Chat\Prompt\World\WorldInventoryPrompt;
use App\Services\Chat\Prompt\World\WorldQuestsPrompt;
use App\Services\Chat\Prompt\World\WorldScenePrompt;
use App\Services\Chat\Tools\AgentModeTools;
use App\Services\Chat\Tools\ArchiveTools;
use App\Services\Chat\Tools\McpTools;
use App\Services\Chat\Tools\ProgramTools;
use App\Services\Chat\Tools\ReportTools;
use App\Services\Chat\Tools\ResultTools;
use App\Services\Chat\Tools\SentimentTools;
use App\Services\Chat\Tools\SkillTools;
use App\Services\Chat\Tools\SubagentTools;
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
            SourcesPrompt::class,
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
            ArchiveTools::class,
            SkillTools::class,
            ReportTools::class,
            SubagentTools::class,
            ProgramTools::class,
            ResultTools::class,
            WorldNavigationTools::class,
            WorldInventoryTools::class,
            WorldFactTools::class,
            WorldQuestTools::class,
            SentimentTools::class,
        ];
    }

    public function commands(): array
    {
        return [CreateImageCommand::class, CreateVideoCommand::class, ChangeBackgroundCommand::class, SendVoiceMessageCommand::class, ExportPdfCommand::class];
    }

    public function rejectsUnknownCommands(): bool
    {
        return true;
    }

    public function showsExpressions(): bool
    {
        return true;
    }

    public function showsSources(): bool
    {
        return true;
    }

    public function streamsReplies(): bool
    {
        return true;
    }

    public function namesConversations(): bool
    {
        return false;
    }

    public function history(ChatTurnContext $turn): array
    {
        $arguments = [$turn->conversation(), $turn->assistant, $turn->userMessage->id];

        // In a world, the conversation also stores the tools residents call on their own, which their activity log covers.
        return $turn->assistant->mode === AssistantMode::Agent && $turn->world() === null
            ? $this->buildConversationHistory->withToolCalls(...$arguments, contextSize: $turn->aiModel?->context_size)
            : $this->buildConversationHistory->handle(...$arguments);
    }
}
