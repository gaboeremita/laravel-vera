<?php

namespace App\Services\Chat\Tools\World;

use App\Actions\World\Facts\SummarizeLearnedFact;
use App\Actions\World\Navigation\ResolveWorldState;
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

class WorldFactTools implements ReportsTurnOutcome, ToolProvider
{
    /** @var array<string, AgentTool> */
    private array $tools = [];

    public function __construct(
        private readonly ResolveWorldState $resolveWorldState,
        private readonly SummarizeLearnedFact $summarizeLearnedFact,
        private readonly LlmResponseTagParser $tagParser,
    ) {}

    /**
     * The tools for secrets the resident keeps or wants to learn.
     */
    public function tools(ChatTurnContext $turn): array
    {
        $world = $turn->world();
        $resident = $world?->sessionResident();
        if ($resident === null || ! $turn->supportsTools()) {
            return [];
        }

        $point = $world->residentPoint();
        $zone = $point !== null ? $this->resolveWorldState->locate($world->region->layout ?? [], $point)['zone'] : null;

        if ($turn->turnMode === TurnMode::Creator || $resident->facts()->exists()) {
            $this->tools['reveal'] = new RevealTool($world->session, $turn->conversation(), $resident, $turn->turnMode, $world->region, $zone['name'] ?? $zone['id'] ?? null);
        }

        if ($turn->turnMode === TurnMode::Creator) {
            $this->tools = [...$this->tools, 'set_fact_known' => new SetFactKnownTool($world->session), 'grant' => new GrantTool($world->session), 'remove' => new RemoveTool($world->session)];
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
        if ($world?->session === null) {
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
