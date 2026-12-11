<?php

namespace App\Services\Chat\Tools\World;

use App\Contracts\ReportsTurnOutcome;
use App\Contracts\ToolProvider;
use App\DTOs\ChatTurnContext;
use App\Services\AgentLoop\Tools\World\Inventory\AskForTool;
use App\Services\AgentLoop\Tools\World\Inventory\CheckHoldsTool;
use App\Services\AgentLoop\Tools\World\Inventory\GiveTool;
use App\Services\AgentLoop\Tools\World\Inventory\MakeItemTool;
use App\Services\ImageGenProviders\ImageGenerationService;
use Illuminate\Contracts\Container\Container;

class WorldInventoryTools implements ReportsTurnOutcome, ToolProvider
{
    /** @var ?array<string, mixed> */
    private ?array $playerBefore = null;

    private ?AskForTool $askFor = null;

    public function __construct(
        private readonly ImageGenerationService $imageGenerationService,
        private readonly Container $container,
    ) {}

    public function tools(ChatTurnContext $turn): array
    {
        $world = $turn->world();
        $player = $world?->playerInventory;
        if ($player === null) {
            return [];
        }

        $this->playerBefore = $player->summary();

        if (! $turn->assistant->body->trades() || ! $turn->supportsTools()) {
            return [];
        }

        $assistantUser = $turn->message->assistantUser;
        $this->askFor = new AskForTool($world->residentInventory, $turn->conversation());
        $tools = [$this->container->make(GiveTool::class, ['giver' => $world->residentInventory, 'receiver' => $player, 'receiverName' => 'the user']), $this->askFor, new CheckHoldsTool($player)];

        if (! $world->creatorTurn && $world->resident->makesItemsAt() !== [] && $this->imageGenerationService->isAvailableFor($assistantUser)) {
            $tools[] = new MakeItemTool($this->imageGenerationService, $assistantUser, $turn->conversation(), $world->residentInventory);
        }

        return $tools;
    }

    /**
     * The player's inventory after the reply, what changed in it, and what the resident asked them for.
     */
    public function outcome(ChatTurnContext $turn, string $reply): array
    {
        $player = $turn->world()?->playerInventory;
        if ($player === null) {
            return [];
        }

        return [
            ...$player->changesSince($this->playerBefore),
            ...($this->askFor?->request !== null ? ['handoverRequest' => $this->askFor->request->toPayload($player)] : []),
        ];
    }
}
