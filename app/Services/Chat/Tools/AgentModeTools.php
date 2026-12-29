<?php

namespace App\Services\Chat\Tools;

use App\Actions\Charts\BuildChart;
use App\Contracts\ToolProvider;
use App\DTOs\ChatTurnContext;
use App\Enums\AssistantMode;
use App\Enums\AssistantPortraitType;
use App\Exceptions\ChatTurnRejected;
use App\Services\AgentLoop\Tools\AskUserTool;
use App\Services\AgentLoop\Tools\BasicCalculatorTool;
use App\Services\AgentLoop\Tools\ChangeBackgroundTool;
use App\Services\AgentLoop\Tools\GetCurrentDatetimeTool;
use App\Services\AgentLoop\Tools\ImageGenerationTool;
use App\Services\AgentLoop\Tools\ShowChartTool;
use App\Services\AgentLoop\Tools\VideoGenerationTool;
use App\Services\ImageGenProviders\ImageGenerationService;
use App\Services\VideoGenProviders\VideoGenerationService;

class AgentModeTools implements ToolProvider
{
    public function __construct(
        private readonly ImageGenerationService $imageGenerationService,
        private readonly VideoGenerationService $videoGenerationService,
        private readonly BuildChart $buildChart,
    ) {}

    public function tools(ChatTurnContext $turn): array
    {
        if ($turn->assistant->mode !== AssistantMode::Agent) {
            return [];
        }

        if (! $turn->aiModel) {
            throw new ChatTurnRejected('This assistant is in agent mode and requires an explicitly selected AI model that supports tool-calling.');
        }

        if (! $turn->supportsTools()) {
            throw new ChatTurnRejected('This assistant is in agent mode and requires a model that supports tool-calling.');
        }

        $assistantUser = $turn->message->assistantUser;
        $conversation = $turn->conversation();

        $tools = $turn->world() === null ? [new GetCurrentDatetimeTool, new AskUserTool, new ShowChartTool($this->buildChart, $conversation)] : [];
        $tools[] = new BasicCalculatorTool;

        if ($this->videoGenerationService->isAvailableFor($assistantUser)) {
            $tools[] = new VideoGenerationTool($this->videoGenerationService, $assistantUser, $conversation);
        }

        if ($this->imageGenerationService->isAvailableFor($assistantUser)) {
            $tools[] = new ImageGenerationTool($this->imageGenerationService, $assistantUser, $conversation);

            if ($turn->assistant->portrait_type === AssistantPortraitType::Avatar3D) {
                $tools[] = new ChangeBackgroundTool($assistantUser, $conversation);
            }
        }

        return $tools;
    }
}
