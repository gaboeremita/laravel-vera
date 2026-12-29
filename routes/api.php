<?php

use App\Http\Controllers\Api\Ai\AiModelController;
use App\Http\Controllers\Api\Ai\AiProviderController;
use App\Http\Controllers\Api\Ai\ImageGenModelController;
use App\Http\Controllers\Api\Ai\ImageGenProviderController;
use App\Http\Controllers\Api\Ai\VideoGenModelController;
use App\Http\Controllers\Api\Ai\VideoGenProviderController;
use App\Http\Controllers\Api\Ai\VoiceModelController;
use App\Http\Controllers\Api\Ai\VoiceProviderController;
use App\Http\Controllers\Api\ArchiveController;
use App\Http\Controllers\Api\Assistants\AssistantController;
use App\Http\Controllers\Api\Assistants\AssistantDiscordChannelController;
use App\Http\Controllers\Api\Assistants\AssistantEmotionController;
use App\Http\Controllers\Api\Assistants\AssistantImageController;
use App\Http\Controllers\Api\Assistants\AssistantMcpServerActionController;
use App\Http\Controllers\Api\Assistants\AssistantMcpServerController;
use App\Http\Controllers\Api\Assistants\AssistantMcpServerToolController;
use App\Http\Controllers\Api\Assistants\AssistantMemoryPromptController;
use App\Http\Controllers\Api\Assistants\AssistantPoseAnimationController;
use App\Http\Controllers\Api\Assistants\AssistantPoseController;
use App\Http\Controllers\Api\Assistants\AssistantPromptController;
use App\Http\Controllers\Api\Assistants\AssistantVrmController;
use App\Http\Controllers\Api\Assistants\AssistantVrmLodController;
use App\Http\Controllers\Api\Assistants\AvatarBackgroundController;
use App\Http\Controllers\Api\Assistants\EmotionController;
use App\Http\Controllers\Api\Assistants\ToolController;
use App\Http\Controllers\Api\Chat\ChatMessageController;
use App\Http\Controllers\Api\Chat\DiscordMessageController;
use App\Http\Controllers\Api\Chat\VoiceController;
use App\Http\Controllers\Api\Conversations\AgentProgressController;
use App\Http\Controllers\Api\Conversations\ConversationBrowserController;
use App\Http\Controllers\Api\Conversations\ConversationController;
use App\Http\Controllers\Api\Conversations\ConversationMemoryController;
use App\Http\Controllers\Api\Conversations\ReportExportController;
use App\Http\Controllers\Api\Conversations\SourceController;
use App\Http\Controllers\Api\Conversations\SubagentController;
use App\Http\Controllers\Api\DiscordController;
use App\Http\Controllers\Api\DocumentController;
use App\Http\Controllers\Api\DraftController;
use App\Http\Controllers\Api\Mcp\McpServerCapabilityController;
use App\Http\Controllers\Api\Mcp\McpServerController;
use App\Http\Controllers\Api\Mcp\McpServerRoleController;
use App\Http\Controllers\Api\Mcp\McpServerRolePermissionController;
use App\Http\Controllers\Api\Mcp\McpServerToolController;
use App\Http\Controllers\Api\SettingsController;
use App\Http\Controllers\Api\World\Activities\ActivityTermsController;
use App\Http\Controllers\Api\World\Activities\ActivityUseController;
use App\Http\Controllers\Api\World\Creator\CreatorConversationController;
use App\Http\Controllers\Api\World\Creator\CreatorFactController;
use App\Http\Controllers\Api\World\Creator\CreatorInventoryController;
use App\Http\Controllers\Api\World\Creator\CreatorObjectController;
use App\Http\Controllers\Api\World\Creator\CreatorOverviewController;
use App\Http\Controllers\Api\World\Creator\CreatorQuestController;
use App\Http\Controllers\Api\World\Creator\CreatorResidentController;
use App\Http\Controllers\Api\World\Creator\CreatorTravelController;
use App\Http\Controllers\Api\World\Creator\CreatorUnlockController;
use App\Http\Controllers\Api\World\Facts\FactController;
use App\Http\Controllers\Api\World\Facts\FactPlayController;
use App\Http\Controllers\Api\World\Inventory\HandoverController;
use App\Http\Controllers\Api\World\Inventory\InventoryController;
use App\Http\Controllers\Api\World\Inventory\ItemController;
use App\Http\Controllers\Api\World\Inventory\ItemImageController;
use App\Http\Controllers\Api\World\Inventory\ItemSoundController;
use App\Http\Controllers\Api\World\Inventory\ItemUseController;
use App\Http\Controllers\Api\World\Inventory\StartingInventoryController;
use App\Http\Controllers\Api\World\Quests\CampaignController;
use App\Http\Controllers\Api\World\Quests\QuestController;
use App\Http\Controllers\Api\World\Quests\QuestOfferController;
use App\Http\Controllers\Api\World\Quests\QuestOptionsController;
use App\Http\Controllers\Api\World\Quests\QuestPlayController;
use App\Http\Controllers\Api\World\Regions\PassageLinkController;
use App\Http\Controllers\Api\World\Regions\RegionController;
use App\Http\Controllers\Api\World\Regions\RegionImageController;
use App\Http\Controllers\Api\World\Regions\RegionTrackController;
use App\Http\Controllers\Api\World\Residents\NpcController;
use App\Http\Controllers\Api\World\Residents\ResidentActivityController;
use App\Http\Controllers\Api\World\Residents\ResidentConversationController;
use App\Http\Controllers\Api\World\Residents\ResidentDecisionController;
use App\Http\Controllers\Api\World\Residents\ResidentObservationController;
use App\Http\Controllers\Api\World\Residents\ResidentStateController;
use App\Http\Controllers\Api\World\Residents\WorldConversationController;
use App\Http\Controllers\Api\World\Residents\WorldResidentController;
use App\Http\Controllers\Api\World\Sessions\WorldSessionController;
use App\Http\Controllers\Api\World\WorldController;
use App\Http\Controllers\Api\World\WorldImageController;
use App\Http\Middleware\EnsureCreatorModeUnlocked;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

Route::middleware('auth:sanctum')->group(function () {
    Route::get('/user', fn (Request $request) => $request->user())->name('user.show');

    Route::get('/tools', [ToolController::class, 'index'])->name('tools.index');

    Route::get('/assistants', [AssistantController::class, 'index'])->name('assistants.index');
    Route::post('/assistants', [AssistantController::class, 'store'])->name('assistants.store');
    Route::get('/assistants/{assistant}', [AssistantController::class, 'show'])->name('assistants.show');
    Route::patch('/assistants/{assistant}', [AssistantController::class, 'update'])->name('assistants.update');
    Route::delete('/assistants/{assistant}', [AssistantController::class, 'destroy'])->name('assistants.destroy');
    Route::post('/assistants/{assistant}/vrm', [AssistantVrmController::class, 'store'])->name('assistants.vrm.store');
    Route::delete('/assistants/{assistant}/vrm', [AssistantVrmController::class, 'destroy'])->name('assistants.vrm.destroy');
    Route::post('/assistants/{assistant}/vrm/lod', [AssistantVrmLodController::class, 'store'])->name('assistants.vrm.lod.store');
    Route::delete('/assistants/{assistant}/vrm/lod', [AssistantVrmLodController::class, 'destroy'])->name('assistants.vrm.lod.destroy');
    Route::post('/assistants/{assistant}/image', [AssistantImageController::class, 'store'])->name('assistants.image.store');
    Route::delete('/assistants/{assistant}/image', [AssistantImageController::class, 'destroy'])->name('assistants.image.destroy');
    Route::get('/assistants/{assistant}/mcp-servers', [AssistantMcpServerController::class, 'index'])->name('assistants.mcp-servers.index');
    Route::get('/assistants/{assistant}/mcp-servers/{mcpServer}', [AssistantMcpServerController::class, 'show'])->name('assistants.mcp-servers.show');
    Route::put('/assistants/{assistant}/mcp-servers/{mcpServer}', [AssistantMcpServerController::class, 'update'])->name('assistants.mcp-servers.update');
    Route::delete('/assistants/{assistant}/mcp-servers/{mcpServer}', [AssistantMcpServerController::class, 'destroy'])->name('assistants.mcp-servers.destroy');
    Route::get('/assistants/{assistant}/mcp-servers/{mcpServer}/tools', [AssistantMcpServerToolController::class, 'index'])->name('assistants.mcp-servers.tools.index');
    Route::put('/assistants/{assistant}/mcp-servers/{mcpServer}/tools', [AssistantMcpServerToolController::class, 'update'])->name('assistants.mcp-servers.tools.update');
    Route::get('/assistants/{assistant}/mcp-servers/{mcpServer}/actions', [AssistantMcpServerActionController::class, 'index'])->name('assistants.mcp-servers.actions.index');
    Route::get('/assistants/{assistant}/mcp-servers/{mcpServer}/actions/{action}/rows', [AssistantMcpServerActionController::class, 'rows'])->name('assistants.mcp-servers.actions.rows');
    Route::post('/assistants/{assistant}/mcp-servers/{mcpServer}/actions/{action}/answer', [AssistantMcpServerActionController::class, 'answer'])->name('assistants.mcp-servers.actions.answer');

    Route::apiResource('worlds', WorldController::class);
    Route::post('/worlds/{world}/card-image', [WorldImageController::class, 'storeCard'])->name('worlds.image.card.store');
    Route::delete('/worlds/{world}/card-image', [WorldImageController::class, 'destroyCard'])->name('worlds.image.card.destroy');
    Route::post('/worlds/{world}/portrait-image', [WorldImageController::class, 'storePortrait'])->name('worlds.image.portrait.store');
    Route::delete('/worlds/{world}/portrait-image', [WorldImageController::class, 'destroyPortrait'])->name('worlds.image.portrait.destroy');
    Route::scopeBindings()->group(function () {
        Route::post('/worlds/{world}/regions', [RegionController::class, 'store'])->name('worlds.regions.store');
        Route::get('/worlds/{world}/regions/{region}', [RegionController::class, 'show'])->name('worlds.regions.show');
        Route::patch('/worlds/{world}/regions/{region}', [RegionController::class, 'update'])->name('worlds.regions.update');
        Route::delete('/worlds/{world}/regions/{region}', [RegionController::class, 'destroy'])->name('worlds.regions.destroy');
        Route::post('/worlds/{world}/regions/{region}/card-image', [RegionImageController::class, 'storeCard'])->name('worlds.regions.image.card.store');
        Route::delete('/worlds/{world}/regions/{region}/card-image', [RegionImageController::class, 'destroyCard'])->name('worlds.regions.image.card.destroy');
        Route::post('/worlds/{world}/regions/{region}/portrait-image', [RegionImageController::class, 'storePortrait'])->name('worlds.regions.image.portrait.store');
        Route::delete('/worlds/{world}/regions/{region}/portrait-image', [RegionImageController::class, 'destroyPortrait'])->name('worlds.regions.image.portrait.destroy');
        Route::post('/worlds/{world}/regions/{region}/track', [RegionTrackController::class, 'store'])->name('worlds.regions.track.store');
        Route::delete('/worlds/{world}/regions/{region}/track', [RegionTrackController::class, 'destroy'])->name('worlds.regions.track.destroy');
        Route::put('/worlds/{world}/regions/{region}/passages/{passage}/link', [PassageLinkController::class, 'update'])->name('worlds.regions.passages.link.update');
        Route::delete('/worlds/{world}/regions/{region}/passages/{passage}/link', [PassageLinkController::class, 'destroy'])->name('worlds.regions.passages.link.destroy');
        Route::get('/worlds/{world}/items', [ItemController::class, 'index'])->name('worlds.items.index');
        Route::post('/worlds/{world}/items', [ItemController::class, 'store'])->name('worlds.items.store');
        Route::patch('/worlds/{world}/items/{item}', [ItemController::class, 'update'])->name('worlds.items.update');
        Route::delete('/worlds/{world}/items/{item}', [ItemController::class, 'destroy'])->name('worlds.items.destroy');
        Route::post('/worlds/{world}/items/{item}/card-image', [ItemImageController::class, 'storeCard'])->name('worlds.items.image.card.store');
        Route::post('/worlds/{world}/items/{item}/sound', [ItemSoundController::class, 'store'])->name('worlds.items.sound.store');
        Route::delete('/worlds/{world}/items/{item}/sound', [ItemSoundController::class, 'destroy'])->name('worlds.items.sound.destroy');
        Route::delete('/worlds/{world}/items/{item}/card-image', [ItemImageController::class, 'destroyCard'])->name('worlds.items.image.card.destroy');
        Route::get('/worlds/{world}/starting-inventories', [StartingInventoryController::class, 'index'])->name('worlds.starting-inventories.index');
        Route::put('/worlds/{world}/starting-inventories/player', [StartingInventoryController::class, 'updatePlayer'])->name('worlds.starting-inventories.player.update');
        Route::put('/worlds/{world}/starting-inventories/residents/{resident}', [StartingInventoryController::class, 'updateResident'])->name('worlds.starting-inventories.residents.update');
        Route::get('/worlds/{world}/facts', [FactController::class, 'world'])->name('worlds.facts.index');
        Route::get('/worlds/{world}/residents/{resident}/facts', [FactController::class, 'index'])->name('worlds.residents.facts.index');
        Route::post('/worlds/{world}/residents/{resident}/facts', [FactController::class, 'store'])->name('worlds.residents.facts.store');
        Route::patch('/worlds/{world}/residents/{resident}/facts/{fact}', [FactController::class, 'update'])->name('worlds.residents.facts.update');
        Route::delete('/worlds/{world}/residents/{resident}/facts/{fact}', [FactController::class, 'destroy'])->name('worlds.residents.facts.destroy');
        Route::get('/worlds/{world}/quests', [QuestController::class, 'index'])->name('worlds.quests.index');
        Route::post('/worlds/{world}/quests', [QuestController::class, 'store'])->name('worlds.quests.store');
        Route::patch('/worlds/{world}/quests/{quest}', [QuestController::class, 'update'])->name('worlds.quests.update');
        Route::delete('/worlds/{world}/quests/{quest}', [QuestController::class, 'destroy'])->name('worlds.quests.destroy');
        Route::get('/worlds/{world}/quest-options', QuestOptionsController::class)->name('worlds.quest-options');
        Route::get('/worlds/{world}/campaigns', [CampaignController::class, 'index'])->name('worlds.campaigns.index');
        Route::post('/worlds/{world}/campaigns', [CampaignController::class, 'store'])->name('worlds.campaigns.store');
        Route::patch('/worlds/{world}/campaigns/{campaign}', [CampaignController::class, 'update'])->name('worlds.campaigns.update');
        Route::delete('/worlds/{world}/campaigns/{campaign}', [CampaignController::class, 'destroy'])->name('worlds.campaigns.destroy');
        Route::get('/worlds/{world}/regions/{region}/activity-terms', [ActivityTermsController::class, 'index'])->name('worlds.regions.activity-terms.index');
        Route::put('/worlds/{world}/regions/{region}/objects/{object}/activities/{activity}/terms', [ActivityTermsController::class, 'update'])->name('worlds.regions.activity-terms.update');
        Route::delete('/worlds/{world}/regions/{region}/objects/{object}/activities/{activity}/terms', [ActivityTermsController::class, 'destroy'])->name('worlds.regions.activity-terms.destroy');
        Route::put('/worlds/{world}/regions/{region}/objects/{object}/starting-inventory', [StartingInventoryController::class, 'updateObject'])->name('worlds.regions.objects.starting-inventory.update');
    });
    Route::put('/worlds/{world}/regions/{region:id}/residents/{assistant}', [WorldResidentController::class, 'upsert'])->name('worlds.regions.residents.upsert');
    Route::delete('/worlds/{world}/regions/{region:id}/residents/{assistant}', [WorldResidentController::class, 'destroy'])->name('worlds.regions.residents.destroy');
    Route::post('/worlds/{world}/regions/{region:id}/residents/{assistant}/move', [WorldResidentController::class, 'move'])->name('worlds.regions.residents.move');
    Route::prefix('worlds/{world}/sessions')->name('worlds.sessions.')->group(function () {
        Route::get('/', [WorldSessionController::class, 'index'])->name('index');
        Route::post('/', [WorldSessionController::class, 'store'])->name('store');

        Route::prefix('{session}')->scopeBindings()->group(function () {
            Route::patch('/', [WorldSessionController::class, 'update'])->name('update');
            Route::put('/position', [WorldSessionController::class, 'updatePosition'])->name('position.update');
            Route::delete('/', [WorldSessionController::class, 'destroy'])->name('destroy');
            Route::post('/resume', [WorldSessionController::class, 'resume'])->name('resume');
            Route::post('/travel', [WorldSessionController::class, 'travel'])->name('travel');

            Route::post('/residents/{resident}/activities', [ResidentActivityController::class, 'store'])->name('residents.activities.store');
            Route::patch('/residents/{resident}/activities/{activity}', [ResidentActivityController::class, 'update'])->name('residents.activities.update');
            Route::put('/residents/{resident}/state', [ResidentStateController::class, 'update'])->name('residents.state.update');
            Route::post('/residents/{resident}/decisions', [ResidentDecisionController::class, 'store'])->name('residents.decisions.store');
            Route::post('/residents/{resident}/observations', [ResidentObservationController::class, 'store'])->name('residents.observations.store');
            Route::get('/residents/{resident}/goods', [InventoryController::class, 'goods'])->name('residents.goods.index');

            Route::post('/residents/{resident}/chat', [WorldConversationController::class, 'store'])->name('residents.chat.store');
            Route::post('/residents/{resident}/chat/messages', [WorldConversationController::class, 'storeMessage'])->name('residents.chat.messages.store');
            Route::post('/residents/{resident}/conversations', [ResidentConversationController::class, 'store'])->name('residents.conversations.store');
            Route::get('/conversations/{residentConversation}', [ResidentConversationController::class, 'show'])->name('conversations.show');
            Route::post('/conversations/{residentConversation}/turns', [ResidentConversationController::class, 'turn'])->name('conversations.turns.store');
            Route::post('/conversations/{residentConversation}/pause', [ResidentConversationController::class, 'pause'])->name('conversations.pause');
            Route::post('/conversations/{residentConversation}/observers', [ResidentConversationController::class, 'observe'])->name('conversations.observers.store');

            Route::get('/inventory', [InventoryController::class, 'show'])->name('inventory.show');
            Route::get('/credit-history', [InventoryController::class, 'creditHistory'])->name('credit-history.index');
            Route::get('/objects/{object}', [InventoryController::class, 'object'])->name('objects.show');
            Route::post('/objects/{object}/take', [InventoryController::class, 'take'])->name('objects.take');
            Route::get('/items/{item}/examine', [ItemUseController::class, 'examine'])->name('items.examine');
            Route::post('/items/{item}/use', [ItemUseController::class, 'use'])->name('items.use');
            Route::post('/activity-uses', [ActivityUseController::class, 'store'])->name('activity-uses.store');
            Route::post('/handovers', [HandoverController::class, 'store'])->name('handovers.store');
            Route::post('/handover-requests/{handoverRequest}/answer', [HandoverController::class, 'answer'])->name('handover-requests.answer');
            Route::post('/conversations/{conversation}/handover-requests/cancel', [HandoverController::class, 'cancel'])->name('conversations.handover-requests.cancel');

            Route::get('/known-facts', [FactPlayController::class, 'index'])->name('known-facts.index');
            Route::get('/reveal-attempts', [FactPlayController::class, 'revealAttempts'])->name('reveal-attempts.index');
            Route::get('/quests', [QuestPlayController::class, 'index'])->name('quests.index');
            Route::get('/quest-events', [QuestPlayController::class, 'events'])->name('quest-events.index');
            Route::post('/quest-runs/{questRun}/abandon', [QuestPlayController::class, 'abandon'])->name('quest-runs.abandon');
            Route::post('/quest-runs/{questRun}/assess', [QuestPlayController::class, 'assess'])->name('quest-runs.assess');
            Route::post('/quest-offers/{offer}/answer', [QuestOfferController::class, 'answer'])->name('quest-offers.answer');
            Route::post('/conversations/{conversation}/quest-offers/withdraw', [QuestOfferController::class, 'withdraw'])->name('conversations.quest-offers.withdraw');

            Route::post('/creator/unlock', [CreatorUnlockController::class, 'store'])->name('creator.unlock');
            Route::prefix('creator')->name('creator.')->middleware(EnsureCreatorModeUnlocked::class)->group(function () {
                Route::get('/', [CreatorOverviewController::class, 'show'])->name('show');
                Route::post('/travel', [CreatorTravelController::class, 'store'])->name('travel');
                Route::post('/residents/{resident}/summon', [CreatorResidentController::class, 'summon'])->name('residents.summon');
                Route::post('/residents/{resident}/send', [CreatorResidentController::class, 'send'])->name('residents.send');
                Route::delete('/residents/{resident}/state', [CreatorResidentController::class, 'destroyState'])->name('residents.state.destroy');
                Route::put('/residents/{resident}/frozen', [CreatorResidentController::class, 'updateFrozen'])->name('residents.frozen.update');
                Route::put('/residents/{resident}/sentiments', [CreatorResidentController::class, 'updateSentiments'])->name('residents.sentiments.update');
                Route::put('/residents/{resident}/conversation', [CreatorConversationController::class, 'update'])->name('residents.conversation.update');
                Route::post('/residents/{resident}/reaction', [CreatorConversationController::class, 'react'])->name('residents.reaction');
                Route::post('/residents/{resident}/opening', [CreatorConversationController::class, 'opening'])->name('residents.opening');
                Route::post('/quests/{quest}/start', [CreatorQuestController::class, 'start'])->name('quests.start');
                Route::post('/quests/{quest}/end', [CreatorQuestController::class, 'end'])->name('quests.end');
                Route::post('/quests/{quest}/reset', [CreatorQuestController::class, 'reset'])->name('quests.reset');
                Route::put('/quests/{quest}/beats/{beat}', [CreatorQuestController::class, 'updateBeat'])->name('quests.beats.update');
                Route::put('/quests/{quest}/flags/{flag}', [CreatorQuestController::class, 'updateFlag'])->name('quests.flags.update');
                Route::put('/facts/{fact}', [CreatorFactController::class, 'update'])->name('facts.update');
                Route::post('/credits', [CreatorInventoryController::class, 'storeCredits'])->name('credits.store');
                Route::get('/inventories', [CreatorInventoryController::class, 'show'])->name('inventories.show');
                Route::post('/inventories/grant', [CreatorInventoryController::class, 'grant'])->name('inventories.grant');
                Route::post('/inventories/move', [CreatorInventoryController::class, 'move'])->name('inventories.move');
                Route::put('/objects/passable', [CreatorObjectController::class, 'updatePassable'])->name('objects.passable.update');
                Route::post('/activity-uses', [CreatorObjectController::class, 'storeActivityUse'])->name('activity-uses.store');
            });
        });
    });
    Route::get('/conversations', [ConversationBrowserController::class, 'index'])->name('conversation-browser.index');
    Route::get('/conversations/{conversation}', [ConversationBrowserController::class, 'show'])->name('conversation-browser.show');
    Route::apiResource('npcs', NpcController::class);

    Route::prefix('assistants/{assistant}')->scopeBindings()->group(function () {
        Route::get('/settings', [SettingsController::class, 'show'])->name('settings.show');
        Route::put('/settings', [SettingsController::class, 'update'])->name('settings.update');
        Route::get('/discord/discovery', [DiscordController::class, 'discovery'])->name('discord.discovery');
        Route::put('/discord/servers/{guildId}/prompt', [DiscordController::class, 'updateServerPrompt'])->name('discord.servers.updatePrompt');
        Route::put('/discord/channels/{channelId}', [AssistantDiscordChannelController::class, 'update'])->name('discord.channels.update');
        Route::put('/discord/channels/{channelId}/prompt', [AssistantDiscordChannelController::class, 'updatePrompt'])->name('discord.channels.updatePrompt');
        Route::get('/conversations', [ConversationController::class, 'index'])->name('conversations.index');
        Route::post('/conversations', [ConversationController::class, 'store'])->name('conversations.store');
        Route::get('/conversations/{conversation}/messages', [ChatMessageController::class, 'index'])->name('conversations.show');
        Route::post('/conversations/{conversation}/messages', [ChatMessageController::class, 'store'])->name('conversations.sendMessage');
        Route::post('/discord-messages', [DiscordMessageController::class, 'store'])->name('conversations.sendDiscordMessage');
        Route::delete('/conversations/{conversation}', [ConversationController::class, 'destroy'])->name('conversations.destroy');
        Route::patch('/conversations/{conversation}', [ConversationController::class, 'update'])->name('conversations.update');
        Route::get('/conversations/{conversation}/agent-progress', [AgentProgressController::class, 'show'])->name('conversations.agent-progress');
        Route::get('/conversations/{conversation}/subagent-runs/{run}', [SubagentController::class, 'index'])->whereUuid('run')->name('conversations.subagents.index');
        Route::post('/conversations/{conversation}/subagents/{subagent}/stop', [SubagentController::class, 'stop'])->name('conversations.subagents.stop');
        Route::post('/conversations/{conversation}/subagents/{subagent}/resume', [SubagentController::class, 'resume'])->name('conversations.subagents.resume');
        Route::post('/conversations/{conversation}/subagents/{subagent}/finish', [SubagentController::class, 'finish'])->name('conversations.subagents.finish');
        Route::post('/conversations/{conversation}/messages/{message}/report-export', [ReportExportController::class, 'store'])->name('conversations.reportExports.store');
        Route::get('/conversations/{conversation}/report-exports/{reportExport}', [ReportExportController::class, 'show'])->name('conversations.reportExports.show');
        Route::get('/conversations/{conversation}/report-exports/{reportExport}/download', [ReportExportController::class, 'download'])->name('conversations.reportExports.download');
        Route::post('/conversations/{conversation}/report-exports/{reportExport}/retry', [ReportExportController::class, 'retry'])->name('conversations.reportExports.retry');
        Route::get('/conversations/{conversation}/sources/{source}', [SourceController::class, 'show'])->name('conversations.sources.show');
        Route::get('/conversations/{conversation}/avatar-background', [AvatarBackgroundController::class, 'show'])->name('conversations.avatar-background');
        Route::get('/conversations/{conversation}/memory', [ConversationMemoryController::class, 'show'])->name('memory.show');
        Route::put('/conversations/{conversation}/memory', [ConversationMemoryController::class, 'update'])->name('memory.update');
        Route::post('/conversations/{conversation}/memory/summarize', [ConversationMemoryController::class, 'summarize'])->name('memory.summarize');
        Route::post('/conversations/{conversation}/memory/unlock', [ConversationMemoryController::class, 'unlock'])->name('memory.unlock');
        Route::get('/prompt', [AssistantPromptController::class, 'show'])->name('prompt.show');
        Route::post('/prompt', [AssistantPromptController::class, 'store'])->name('prompt.store');
        Route::put('/prompt', [AssistantPromptController::class, 'update'])->name('prompt.update');
        Route::delete('/prompt', [AssistantPromptController::class, 'destroy'])->name('prompt.destroy');
        Route::get('/memory-prompt', [AssistantMemoryPromptController::class, 'show'])->name('memory-prompt.show');
        Route::put('/memory-prompt', [AssistantMemoryPromptController::class, 'update'])->name('memory-prompt.update');

        Route::post('/voice/transcribe', [VoiceController::class, 'transcribe'])->name('voice.transcribe');
        Route::post('/voice/synthesize', [VoiceController::class, 'synthesize'])->name('voice.synthesize');

        Route::get('/emotions', [EmotionController::class, 'index'])->name('emotions.index');
        Route::prefix('/emotions')->name('assistants.emotions.')->group(function () {
            Route::post('/', [AssistantEmotionController::class, 'store'])->name('store');
            Route::post('/{emotion}', [AssistantEmotionController::class, 'update'])->name('update');
            Route::delete('/{emotion}', [AssistantEmotionController::class, 'destroy'])->name('destroy');
        });

        Route::prefix('/poses')->name('assistants.poses.')->group(function () {
            // Registered before the {pose} wildcard routes below so the
            // literal "default" segment isn't swallowed by them.
            Route::post('/default', [AssistantPoseController::class, 'updateDefault'])->name('default.update');
            Route::post('/default/animation', [AssistantPoseAnimationController::class, 'storeDefault'])->name('default.animation.store');
            Route::delete('/default/animation', [AssistantPoseAnimationController::class, 'destroyDefault'])->name('default.animation.destroy');

            Route::post('/', [AssistantPoseController::class, 'store'])->name('store');
            Route::post('/{pose}', [AssistantPoseController::class, 'update'])->name('update');
            Route::delete('/{pose}', [AssistantPoseController::class, 'destroy'])->name('destroy');
            Route::post('/{pose}/animation', [AssistantPoseAnimationController::class, 'store'])->name('animation.store');
            Route::delete('/{pose}/animation', [AssistantPoseAnimationController::class, 'destroy'])->name('animation.destroy');
        });
    });

    foreach ([
        'ai' => [AiProviderController::class, AiModelController::class],
        'image-gen' => [ImageGenProviderController::class, ImageGenModelController::class],
        'video-gen' => [VideoGenProviderController::class, VideoGenModelController::class],
        'voice' => [VoiceProviderController::class, VoiceModelController::class],
    ] as $type => [$providerController, $modelController]) {
        Route::apiResource("{$type}-providers", $providerController)->except('show')->parameters(["{$type}-providers" => 'provider']);
        Route::apiResource("{$type}-providers.models", $modelController)->only(['store', 'update', 'destroy'])->names("{$type}-models")->parameters(["{$type}-providers" => 'provider']);
    }

    Route::apiResource('mcp-servers', McpServerController::class)->except('show')->parameters(['mcp-servers' => 'mcpServer']);
    Route::post('/mcp-servers/capabilities', [McpServerCapabilityController::class, 'index'])->name('mcp-servers.capabilities.load');
    Route::post('/mcp-servers/tools', [McpServerToolController::class, 'index'])->name('mcp-servers.tools.load');
    Route::post('/mcp-servers/roles', [McpServerRoleController::class, 'index'])->name('mcp-servers.roles.load');
    Route::post('/mcp-servers/roles/{role}/permissions', [McpServerRolePermissionController::class, 'index'])->name('mcp-servers.roles.permissions.load');

    Route::get('/archives', [ArchiveController::class, 'index'])->name('archives.index');
    Route::get('/archives/{archive}', [ArchiveController::class, 'show'])->name('archives.show');
    Route::get('/archives/{archive}/export', [ArchiveController::class, 'export'])->name('archives.export');
    Route::get('/archives/{archive}/search', [ArchiveController::class, 'search'])->name('archives.search');
    Route::post('/archives', [ArchiveController::class, 'store'])->name('archives.store');
    Route::put('/archives/{archive}', [ArchiveController::class, 'update'])->name('archives.update');
    Route::delete('/archives/{archive}', [ArchiveController::class, 'destroy'])->name('archives.destroy');
    Route::put('/archives/{archive}/drafting-model', [ArchiveController::class, 'updateDraftingModel'])->name('archives.drafting-model.update');
    Route::post('/archives/{archive}/drafts', [DraftController::class, 'storeAll'])->name('archives.drafts.store');
    Route::apiResource('archives.documents', DocumentController::class)->only(['index', 'show', 'store', 'destroy']);
    Route::apiResource('archives.documents.drafts', DraftController::class)->only(['index', 'store', 'destroy']);
    Route::post('/archives/{archive}/documents/{document}/drafts/{draft}/accept', [DraftController::class, 'accept'])->name('archives.documents.drafts.accept');

});
