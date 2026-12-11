<?php

namespace App\Actions\World\Quests;

use App\Actions\Assistants\BuildSentimentsPrompt;
use App\Actions\World\Inventory\ResolveInventory;
use App\Actions\World\Inventory\TransferInventory;
use App\Actions\World\Narration\Narrate;
use App\Actions\World\Narration\ResolveNarratorModel;
use App\Actions\World\Residents\AppendWorldConversationContext;
use App\Actions\World\Residents\ResidentInstructions;
use App\Actions\World\Residents\ResolveResidentRegion;
use App\Contracts\LlmProvider;
use App\Directors\PromptDirector;
use App\Enums\World\QuestEventType;
use App\Enums\World\QuestStatus;
use App\Models\Assistants\Sentiment;
use App\Models\Conversations\Conversation;
use App\Models\World\Inventory\Inventory;
use App\Models\World\Inventory\InventoryItem;
use App\Models\World\Inventory\Item;
use App\Models\World\Quests\WorldSessionQuest;
use App\Models\World\Regions\Region;
use App\Models\World\Residents\WorldResident;
use App\Services\AgentLoop\Tools\World\Quests\GiveRewardTool;
use App\Services\LlmProviders\LlmManager;
use RuntimeException;

/**
 * Pays a completed quest's reward. The giver named in the definition reads
 * what the author told them, how the quest went and what they hold, and
 * decides what to hand over: a resident on their own model and in their own
 * voice, an object through the world's narrator.
 */
class GiveQuestRewardAction
{
    private const EXCLUDED_PROMPT_SECTIONS = ['world_awareness', 'poses and movement', 'world_places', 'emotion tags', 'pose tags', ...ResidentInstructions::RESIDENT_TURN_EXCLUDED_SECTIONS];

    public function __construct(
        private readonly ResolveInventory $resolveInventory,
        private readonly TransferInventory $transferInventory,
        private readonly RecordQuestEvent $recordQuestEvent,
        private readonly BroadcastQuestRuns $broadcastQuestRuns,
        private readonly LlmManager $llmManager,
        private readonly ResolveResidentRegion $resolveResidentRegion,
        private readonly AppendWorldConversationContext $appendWorldConversationContext,
        private readonly ResolveNarratorModel $resolveNarratorModel,
        private readonly Narrate $narrate,
    ) {}

    public function handle(WorldSessionQuest $run): void
    {
        $run->loadMissing(['quest', 'worldSession.worldUser.world']);
        $reward = $run->quest->reward();
        if ($reward === null || $run->status !== QuestStatus::Completed || isset($run->state['reward'])) {
            return;
        }

        $session = $run->worldSession;
        $world = $session->worldUser->world;
        $resident = isset($reward['from']['resident']) ? $world->residents()->with('assistant')->findOrFail($reward['from']['resident']) : null;
        $region = $resident === null ? $world->regions()->findOrFail($reward['from']['object']['region']) : null;
        $giver = $resident !== null
            ? $this->resolveInventory->forResident($session, $resident)
            : $this->resolveInventory->forObject($session, $region, $reward['from']['object']['object']);
        $giverName = $resident?->assistant->name ?? ($region->regionLayout()->object($reward['from']['object']['object'])['name'] ?? $reward['from']['object']['object']);

        $sentiment = $resident !== null && $world->sentimentNames() !== [] ? Sentiment::inSession($session, $resident) : null;
        $tool = new GiveRewardTool($this->held($giver), $giver->holder->countsCredits() ? $giver->credits : null, sentiments: $sentiment?->names() ?? []);
        [$provider, $system] = $resident !== null
            ? $this->asResident($run, $resident)
            : $this->asObject($run, $region, $giverName);

        $response = $provider->chat(
            messages: [['role' => 'system', 'content' => $system], ['role' => 'user', 'content' => $this->situation($run, $reward['prose'], $giver, $sentiment)]],
            tools: [['name' => $tool->name(), 'description' => $tool->description(), 'parameters' => $tool->parameters()]],
        );
        $call = collect($response->toolCalls)->firstWhere('name', $tool->name())
            ?? throw new RuntimeException("{$giverName} gave no reward for {$run->quest->title}.");
        $given = $tool->handle($call->arguments);

        $player = $this->resolveInventory->forPlayer($session);
        $this->transferInventory->handle($giver, $player, $given['credits'], $given['items'], "Reward for {$run->quest->title}");

        if ($sentiment !== null && $given['sentiments'] !== []) {
            $sentiment->adjust($given['sentiments']);
        }

        $received = collect($given['items'])->map(fn (int $quantity, int $itemId) => ['name' => Item::find($itemId)->name, 'quantity' => $quantity])->values()->all();
        $record = ['giverName' => $giverName, 'line' => $given['line'], 'credits' => $given['credits'], 'items' => $received];
        $run->mergeState(['reward' => $record]);
        $run->save();
        $this->recordQuestEvent->handle($run, QuestEventType::RewardGiven, payload: [...$record, 'prose' => $reward['prose'], 'sentiments' => $given['sentiments']]);

        if ($resident !== null && $given['line'] !== '') {
            $this->tellInConversation($run, $resident, $given['line']);
        }

        $this->broadcastQuestRuns->handle($session->id, [$run], [[
            ...BroadcastQuestRuns::notice('rewardGiven', $run, $given['line']),
            'giverName' => $giverName,
            'fromResident' => $resident !== null,
            'reward' => $record,
            'inventory' => $player->summary(),
        ]]);
    }

    /**
     * @return array{0: LlmProvider, 1: string}
     */
    private function asResident(WorldSessionQuest $run, WorldResident $resident): array
    {
        $session = $run->worldSession;
        $assistantUser = $session->assistantUserOf($resident);
        $region = $this->resolveResidentRegion->handle($session, $resident);
        $aiModel = $this->llmManager->selectedModel($assistantUser);

        $director = (new PromptDirector($resident->assistant->prompt))->withModelPrompts($aiModel);
        $this->appendWorldConversationContext->handle($director, $resident->assistant, $region);
        $director->except(self::EXCLUDED_PROMPT_SECTIONS);
        $director->append('the reward', implode(' ', array_filter([
            'The user just completed a quest you are part of, and you are the one who rewards them. Read what the story asks of you, how the user did, how you feel about them and what you hold, then decide in character what to give and call the give_reward tool once, with what you say to the user as you hand it over.',
            $session->worldUser->world->sentimentNames() !== [] ? 'Let the quest move your feelings about the user too, usually 1 to 3 points each: someone rude who still got the job done might rise in one and fall in another.' : null,
        ])));

        return [$this->llmManager->forModel($aiModel), $director->build()->fullText()];
    }

    /**
     * @return array{0: LlmProvider, 1: string}
     */
    private function asObject(WorldSessionQuest $run, Region $region, string $objectName): array
    {
        $world = $run->worldSession->worldUser->world;
        $system = implode("\n\n", [
            "You are the narrator of {$world->name}, a role-playing world. {$world->description}",
            "The scene is {$region->name}: {$region->description}",
            "The user just completed a quest, and its reward comes from {$objectName}. Read what the story asks for, how the user did and what {$objectName} holds, then decide what the user receives and call the give_reward tool once, describing in one to three sentences in second person what they find.",
        ]);

        return [$this->resolveNarratorModel->handle($world), $system];
    }

    private function situation(WorldSessionQuest $run, string $prose, Inventory $giver, ?Sentiment $sentiment): string
    {
        $ending = $run->ending ?? [];
        $scores = collect($ending['scores'] ?? []);
        $total = $scores->isEmpty() ? null : round($scores->avg('score'), 1);

        return collect([
            'Quest' => "{$run->quest->title}: {$run->quest->description()}",
            'Ending' => trim(($ending['title'] ?? '').(($ending['tier'] ?? null) ? " ({$ending['tier']})" : '').': '.($ending['epilogue'] ?? ''), ' :'),
            'Total score' => $total !== null ? "{$total}/10" : null,
            'Scores' => $scores->isEmpty() ? null : $scores->map(fn (array $score) => "{$score['dimension']} {$score['score']}/10 ({$score['reason']})")->implode('; '),
            'How you feel about the user (-10 to 10)' => $sentiment === null ? null : collect($sentiment->scores())->map(fn (float $value, string $name) => "{$name} ".BuildSentimentsPrompt::format($value))->implode(', '),
            'Holding' => $this->narrate->holdings($giver),
            'What the story asks of the reward' => $prose,
        ])->filter()->map(fn (string $value, string $label) => "{$label}: {$value}")->implode("\n");
    }

    /**
     * @return array<string, array{id: int, quantity: ?int}>
     */
    private function held(Inventory $inventory): array
    {
        return $inventory->items()->with('item')->get()
            ->mapWithKeys(fn (InventoryItem $held) => [$held->item->name => ['id' => $held->item_id, 'quantity' => $held->quantity]])
            ->all();
    }

    /**
     * The resident's line lands in their conversation with the user in this
     * session, so it shows when the chat is opened and they remember saying it.
     */
    private function tellInConversation(WorldSessionQuest $run, WorldResident $resident, string $line): void
    {
        Conversation::withResident($run->worldSession, $resident)->messages()->create(['role' => 'assistant', 'content' => $line]);
    }
}
