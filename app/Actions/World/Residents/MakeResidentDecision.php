<?php

namespace App\Actions\World\Residents;

use App\Actions\ComposeChatRequest;
use App\Actions\World\Inventory\BuildVendorsPrompt;
use App\Actions\World\Inventory\ResolveInventory;
use App\Actions\World\Navigation\ResolveUserActivity;
use App\Actions\World\Navigation\ResolveWorldState;
use App\Actions\World\Quests\BuildQuestsPrompt;
use App\Directors\PromptDirector;
use App\DTOs\ModelRunResult;
use App\Enums\AssistantKind;
use App\Enums\Posture;
use App\Enums\TurnMode;
use App\Enums\TurnSection;
use App\Exceptions\ChatTurnRejected;
use App\Models\Assistants\Assistant;
use App\Models\Assistants\AssistantUser;
use App\Models\Conversations\Conversation;
use App\Models\Conversations\Message;
use App\Models\User;
use App\Models\World\Regions\Region;
use App\Models\World\Residents\WorldResident;
use App\Models\World\Sessions\WorldSession;
use App\Services\AgentLoop\Tools\World\Activities\ActivityGate;
use App\Services\AgentLoop\Tools\World\Inventory\MakeItemTool;
use App\Services\AgentLoop\Tools\World\WorldToolbox;
use App\Services\Chat\ChatModelRunner;
use App\Services\ImageGenProviders\ImageGenerationService;
use App\Services\LlmProviders\LlmManager;
use App\Services\LlmResponseTagParser;
use Illuminate\Support\Arr;

/**
 * What an autonomous resident does next while no one is talking to them:
 * a step chosen with the world tools, recorded as their activity, and the
 * line they say with it, if any.
 */
class MakeResidentDecision
{
    /** How long a resident waits after a conversation with an NPC before they start another one with an NPC. */
    private const NPC_CONVERSATION_GAP_SECONDS = 300;

    /** A decision is one short line, so the resident's model reasons little over it. */
    private const REASONING_EFFORT = 'low';

    public function __construct(
        private readonly ResolveResidentRegion $resolveResidentRegion,
        private readonly ApplyResidentZoneAccess $applyResidentZoneAccess,
        private readonly ResolveWorldState $resolveWorldState,
        private readonly ResolveUserActivity $resolveUserActivity,
        private readonly AppendWorldConversationContext $appendWorldConversationContext,
        private readonly BuildResidentWorldPrompt $buildResidentWorldPrompt,
        private readonly BuildVendorsPrompt $buildVendorsPrompt,
        private readonly BuildQuestsPrompt $buildQuestsPrompt,
        private readonly ResolveInventory $resolveInventory,
        private readonly ImageGenerationService $imageGenerationService,
        private readonly ComposeChatRequest $composeChatRequest,
        private readonly LlmManager $llmManager,
        private readonly ChatModelRunner $modelRunner,
        private readonly LlmResponseTagParser $tagParser,
        private readonly RecordResidentActivity $recordResidentActivity,
        private readonly RecallResidentMemory $recallResidentMemory,
    ) {}

    /**
     * @param  array<string, mixed>  $validated  what the world view sent about the moment
     * @return array{line: string, action: ?array<string, mixed>, pose: ?string, activityId: int, messageId: ?int}
     *
     * @throws ChatTurnRejected when the resident's model can't use the world tools
     */
    public function handle(User $user, WorldSession $session, WorldResident $resident, array $validated): array
    {
        $world = $session->worldUser->world;
        $assistant = $resident->assistant;
        $region = $this->resolveResidentRegion->inCurrentRegion($session, $resident);
        $residentRegion = $this->applyResidentZoneAccess->handle($region, $resident);

        $assistantUser = AssistantUser::where('assistant_id', $assistant->id)->where('user_id', $user->id)->firstOrFail();
        $aiModel = $this->llmManager->resolveModelForAssistantUser($assistantUser);
        if ($assistant->kind !== AssistantKind::WorldNpc && ! $aiModel?->supports_tools) {
            throw new ChatTurnRejected('Assistants living in a world need a model that supports tool calling. Choose one in this assistant\'s settings.');
        }

        $conversation = $assistantUser->conversations()->firstOrCreate(
            ['world_session_id' => $session->id],
            ['title' => 'New conversation'],
        );

        $positions = $validated['positions'] ?? null;
        $residentPoint = $positions['residents'][$resident->id] ?? null;
        $location = $residentPoint !== null
            ? $this->resolveWorldState->locate($residentRegion->layout ?? [], $residentPoint)
            : ['floor' => null, 'zone' => null, 'zoneChain' => []];
        $occupiedSpots = $validated['occupiedSpots'] ?? [];
        $posture = Posture::from($validated['residentPosture'] ?? Posture::Standing->value);

        $userActivity = $this->resolveUserActivity->handle($residentRegion, $validated['userState'] ?? null);
        $residentActivity = $this->resolveUserActivity->handle($residentRegion, $validated['residentState'] ?? null, 'residentState');

        $busyWith = isset($validated['userBusyWith']) && $validated['userBusyWith'] !== $resident->id
            ? $world->residents()->with('assistant')->find($validated['userBusyWith'])?->assistant->name
            : null;
        $busyWithOthers = collect($validated['busyResidents'] ?? [])->mapWithKeys(fn (array $busy) => [(int) $busy['id'] => $busy['talkingWith'] ?? null])->all();
        $director = (new PromptDirector($assistant->prompt))->withModelPrompts($aiModel);
        $this->appendWorldConversationContext->handle($director, $assistant, $residentRegion, $positions, $session, $userActivity, $validated['stackedSpots'] ?? [], $busyWith, $residentActivity, $busyWithOthers, $conversation);
        $director->addToTurn(TurnSection::CurrentState, 'available activities', $this->buildResidentWorldPrompt->availableActivities($residentRegion, $assistant, $location, $occupiedSpots, $posture, $positions['user'] ?? null, $validated['userState']['spotId'] ?? null));
        $vendors = $assistant->body->trades() ? $this->buildVendorsPrompt->handle($session, $region, $resident, $positions) : null;
        if ($vendors !== null) {
            $director->addToTurn(TurnSection::CurrentState, 'for sale nearby', $vendors);
        }
        $companions = $this->companions($residentRegion, $resident, $session, $positions, array_keys($busyWithOthers));
        $userInSight = $residentPoint !== null && isset($positions['user']) && $this->resolveWorldState->sharesRoom($residentRegion->layout ?? [], $residentPoint, $positions['user']);
        $questsPrompt = $assistant->body->trades() ? $this->buildQuestsPrompt->handle($session, $resident, TurnMode::BetweenResidents) : null;
        if ($questsPrompt !== null) {
            $director->addToTurn(TurnSection::RecentActivity, 'quests', $questsPrompt);
        }
        $recentConversation = $this->buildResidentWorldPrompt->recentConversation($conversation);
        if ($recentConversation !== null) {
            $director->addToTurn(TurnSection::RecentActivity, 'recent conversation', $recentConversation);
        }
        $director->append('next step', $this->buildResidentWorldPrompt->idleInstruction($assistant->body));
        $director->except([...BuildResidentWorldPrompt::RESIDENT_TURN_EXCLUDED_SECTIONS, 'emotion tags', 'pose tags']);
        $director->withLongTermMemory($conversation);

        $toolbox = new WorldToolbox($residentRegion, $location['zoneChain'], $occupiedSpots, $assistant->posturesByPoseName(), $companions, userAvailable: $busyWith === null, userInSight: $userInSight, residentPoint: $residentPoint, recall: fn () => $this->recallResidentMemory->handle($assistant, $user), body: $assistant->body);
        $residentIdsInRoom = $residentPoint !== null ? $this->resolveWorldState->residentIdsInRoom($region->layout ?? [], $residentPoint, $positions['residents'] ?? []) : [];
        $residentInventory = $this->resolveInventory->forResident($session, $resident);
        $toolbox->withActivityGate(new ActivityGate($region, $residentInventory, $residentIdsInRoom));
        $tools = $toolbox->idleTools();
        if (in_array($residentActivity['activity']['id'] ?? null, $resident->makesItemsAt(), true) && $this->imageGenerationService->isAvailableFor($assistantUser)) {
            $tools[] = new MakeItemTool($this->imageGenerationService, $assistantUser, $conversation, $residentInventory);
        }

        $result = $this->modelRunner->run(
            $assistant,
            $aiModel?->withReasoningEffort(self::REASONING_EFFORT),
            $this->composeChatRequest->handle($director->build(), [], ['role' => 'user', 'content' => '[A moment passes in the world.]']),
            $conversation,
            $tools,
        );

        return $this->record($result, $toolbox, $assistant, $conversation, $session, $resident, $region, $location);
    }

    /**
     * The residents they can start talking to, resident id by name: everyone
     * in the same room as them who is not talking with someone, on the way to
     * talk to someone, or being walked over to.
     *
     * @param  ?array{user?: array{x: float, y: float, z: float}, residents?: array<int|string, array{x: float, y: float, z: float}>}  $positions
     * @param  array<int, int>  $busyResidentIds  residents the world reports busy
     * @return array<string, int>
     */
    private function companions(Region $region, WorldResident $resident, WorldSession $session, ?array $positions, array $busyResidentIds): array
    {
        $own = $positions['residents'][$resident->id] ?? null;
        if ($own === null) {
            return [];
        }

        $busyAssistantIds = Conversation::liveInSession($session->id)
            ->get(['owner_id', 'counterpart_id'])
            ->flatMap(fn (Conversation $conversation) => [$conversation->owner_id, $conversation->counterpart_id])
            ->all();

        $assistantMorph = (new Assistant)->getMorphClass();
        $recentPartnerIds = Conversation::involving($resident->assistant)
            ->where('world_session_id', $session->id)
            ->where('owner_type', $assistantMorph)
            ->where('counterpart_type', $assistantMorph)
            ->whereRaw('coalesce(resumed_at, created_at) >= ?', [now()->subSeconds(self::NPC_CONVERSATION_GAP_SECONDS)])
            ->get(['owner_id', 'counterpart_id'])
            ->flatMap(fn (Conversation $conversation) => [$conversation->owner_id, $conversation->counterpart_id]);
        $talkedToNpcLately = Assistant::whereIn('id', $recentPartnerIds)->whereKeyNot($resident->assistant_id)->where('kind', AssistantKind::WorldNpc)->exists();

        return $region->world->residents()->with('assistant')->whereKeyNot($resident->id)->get()
            ->reject(fn (WorldResident $other) => in_array($other->assistant_id, $busyAssistantIds, true) || in_array($other->id, $busyResidentIds, true))
            ->reject(fn (WorldResident $other) => $talkedToNpcLately && $other->assistant->kind === AssistantKind::WorldNpc)
            ->filter(fn (WorldResident $other) => isset($positions['residents'][$other->id]) && $this->resolveWorldState->sharesRoom($region->layout ?? [], $own, $positions['residents'][$other->id]))
            ->mapWithKeys(fn (WorldResident $other) => [$other->assistant->name => $other->id])
            ->all();
    }

    /**
     * @param  array{floor: ?array, zone: ?array, zoneChain: array<int, array>}  $location
     * @return array{line: string, action: ?array<string, mixed>, pose: ?string, activityId: int, messageId: ?int}
     */
    private function record(ModelRunResult $result, WorldToolbox $toolbox, Assistant $assistant, Conversation $conversation, WorldSession $session, WorldResident $resident, Region $region, array $location): array
    {
        $parsed = $this->tagParser->parse($result->content, $assistant);
        $line = trim($parsed['content']);
        $action = $toolbox->chosenAction();
        $pose = $action === null ? $parsed['pose'] : null;
        $withOpening = function (array $talk) use ($assistant): array {
            $opening = $this->tagParser->parse($talk['line'], $assistant);

            return [
                ...$talk,
                'line' => $this->tagParser->stripStrayTags($opening['content']),
                'pose' => $opening['pose'],
                'expression' => Message::expressionFrom($opening, ['verb' => 'talk_to', 'target' => $talk['target']], $this->tagParser->strayTags($opening['content'])),
            ];
        };
        if (($action['verb'] ?? null) === 'talk_to') {
            $action = $withOpening($action);
        }
        if (isset($action['steps'])) {
            $action['steps'] = array_map(fn (array $step) => ($step['verb'] ?? null) === 'talk_to' ? $withOpening($step) : $step, $action['steps']);
        }
        $thought = '/^\s*([*_]*)\((.+?)\)\1/su';
        $reason = preg_match($thought, $line, $match) === 1 ? trim($match[2]) : null;
        $narration = trim(preg_replace($thought, '', $line, 1));

        $activity = $this->recordResidentActivity->handle($session, $resident, $region, [
            'source' => 'idle',
            'verb' => $action['verb'] ?? ($pose !== null ? 'pose' : 'stay'),
            'target' => $action['target'] ?? $pose,
            'activity' => $action['activity'] ?? null,
            'reason' => $reason !== null ? mb_substr($reason, 0, 500) : null,
            'narration' => $narration !== '' ? $narration : null,
            'zone_id' => $location['zone']['id'] ?? null,
        ]);

        $message = $line !== '' ? $conversation->messages()->create(['role' => 'assistant', 'source' => 'idle', 'content' => $line, 'expression' => Message::expressionFrom($parsed, $action === null ? null : Arr::except($action, ['expression']))]) : null;

        return [
            'line' => $line,
            'action' => $action,
            'pose' => $pose,
            'activityId' => $activity->id,
            'messageId' => $message?->id,
        ];
    }
}
