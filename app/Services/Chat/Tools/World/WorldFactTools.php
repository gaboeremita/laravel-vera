<?php

namespace App\Services\Chat\Tools\World;

use App\Actions\World\Facts\SummarizeLearnedFact;
use App\Contracts\AgentTool;
use App\Contracts\ReportsTurnOutcome;
use App\Contracts\ToolProvider;
use App\DTOs\ChatTurnContext;
use App\Enums\TurnMode;
use App\Models\World\Facts\KnownFact;
use App\Services\AgentLoop\Tools\World\Facts\AcknowledgeTool;
use App\Services\AgentLoop\Tools\World\Facts\RevealTool;
use App\Services\AgentLoop\Tools\World\Facts\SetFactKnownTool;
use App\Services\AgentLoop\Tools\World\Inventory\GrantTool;
use App\Services\AgentLoop\Tools\World\Inventory\RemoveTool;
use App\Services\LlmResponseTagParser;
use Illuminate\Contracts\Container\Container;

class WorldFactTools implements ReportsTurnOutcome, ToolProvider
{
    /** @var array<string, AgentTool> */
    private array $tools = [];

    public function __construct(
        private readonly SummarizeLearnedFact $summarizeLearnedFact,
        private readonly LlmResponseTagParser $tagParser,
        private readonly Container $container,
    ) {}

    /**
     * The tools for secrets the resident keeps or wants to learn.
     */
    public function tools(ChatTurnContext $turn): array
    {
        $world = $turn->world();
        $resident = $world?->resident;
        if ($resident === null || ! $turn->supportsTools()) {
            return [];
        }

        $zone = $world->region->regionLayout()->zoneAt($world->residentPoint());

        if ($turn->turnMode === TurnMode::Creator || $resident->facts()->exists()) {
            $this->tools['reveal'] = $this->container->make(RevealTool::class, ['session' => $world->session, 'conversation' => $turn->conversation(), 'holder' => $resident, 'mode' => $turn->turnMode, 'region' => $world->region, 'zone' => $zone['name'] ?? $zone['id'] ?? null]);
        }

        if ($turn->turnMode === TurnMode::Creator) {
            $this->tools = [...$this->tools, 'set_fact_known' => $this->container->make(SetFactKnownTool::class, ['session' => $world->session]), 'grant' => $this->container->make(GrantTool::class, ['session' => $world->session]), 'remove' => $this->container->make(RemoveTool::class, ['session' => $world->session])];
        } else {
            $acknowledge = new AcknowledgeTool($world->session, $resident);
            if ($acknowledge->knownFacts()->isNotEmpty()) {
                $this->tools['acknowledge'] = $acknowledge;
            }
        }

        return array_values($this->tools);
    }

    /**
     * The facts the player learned during the reply, with the summary of
     * what the resident told them written for those they heard from them.
     */
    public function outcome(ChatTurnContext $turn, string $reply): array
    {
        $world = $turn->world();
        if ($world === null) {
            return [];
        }

        $learned = [...($this->tools['reveal']->learned ?? []), ...($this->tools['set_fact_known']->learned ?? [])];
        if ($learned === []) {
            return ['learnedFacts' => []];
        }

        $inStory = $this->tagParser->stripOutOfCharacter($this->tagParser->parse($reply, $turn->assistant)['content']);

        return ['learnedFacts' => collect($learned)
            ->map(fn (KnownFact $known) => $known->summary === '' ? $this->summarizeLearnedFact->handle($world->world, $known, $turn->assistant->name, $inStory) : $known)
            ->map(fn (KnownFact $known) => $known->toPayload())
            ->values()
            ->all()];
    }
}
