<?php

use App\Enums\World\QuestStatus;
use App\Jobs\World\GiveQuestReward;
use App\Models\Ai\AiModel;
use App\Models\Assistants\Assistant;
use App\Models\Assistants\AssistantUser;
use App\Models\Conversations\Conversation;
use App\Models\Settings;
use App\Models\World\Quests\WorldSessionQuest;
use App\Models\World\Residents\WorldResident;
use App\Services\AvatarBackground\AvatarBackgroundPromptEnhancer;
use App\Services\ImageGenProviders\ImageGenPromptEnhancer;
use App\Services\VideoGenProviders\VideoGenPromptEnhancer;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;

uses(RefreshDatabase::class);

const MODEL_PROMPT_SECTIONS = "# PROVIDER PROMPT\nWrite plain text.\n\n# MODEL PROMPT\nKeep replies short.";

/**
 * Gives the scenario's only LLM model and its provider a prompt each.
 */
function writeModelPrompts(?string $providerPrompt = 'Write plain text.', ?string $modelPrompt = 'Keep replies short.'): void
{
    $aiModel = AiModel::sole();
    $aiModel->provider->update(['prompt' => $providerPrompt]);
    $aiModel->update(['prompt' => $modelPrompt]);
}

function systemTextOfRequest(int $index = 0): string
{
    return collect(Http::recorded()[$index][0]['messages'])->firstWhere('role', 'system')['content'];
}

/**
 * A second resident in the world, whose assistant uses the same LLM model.
 */
function addSecondResident(array $scenario): WorldResident
{
    [$user, , , $region] = $scenario;
    $assistant = Assistant::factory()->create(['name' => 'Mara']);
    AssistantUser::factory()->create(['user_id' => $user->id, 'assistant_id' => $assistant->id]);
    Settings::create(['user_id' => $user->id, 'assistant_id' => $assistant->id, 'data' => ['ai_model_id' => AiModel::sole()->id]]);

    return $region->residents()->create(['assistant_id' => $assistant->id, 'position' => ['x' => 3, 'y' => 0, 'z' => 3], 'behavior' => 'autonomous']);
}

describe('chat', function () {
    it('sends the provider prompt and then the model prompt with the assistant\'s own prompt', function () {
        [$user, $assistant, $conversation] = setUpAgentAssistant('assistant', ['prompt' => ['identity' => 'You are Vera.']]);
        writeModelPrompts();
        fakeTurn(finalAnswerResponse('Hello.'));

        $this->actingAs($user)->postJson(route('conversations.sendMessage', ['assistant' => $assistant->id, 'conversation' => $conversation->id]), [
            'message' => ['content' => 'Hi'],
        ])->assertSuccessful();

        expect(systemTextOfRequest())->toStartWith("# IDENTITY\nYou are Vera.\n\n".MODEL_PROMPT_SECTIONS);
    });

    it('adds no section for a prompt that is empty', function (?string $providerPrompt, ?string $modelPrompt, string $present, string $absent) {
        [$user, $assistant, $conversation] = setUpAgentAssistant('assistant');
        writeModelPrompts($providerPrompt, $modelPrompt);
        fakeTurn(finalAnswerResponse('Hello.'));

        $this->actingAs($user)->postJson(route('conversations.sendMessage', ['assistant' => $assistant->id, 'conversation' => $conversation->id]), [
            'message' => ['content' => 'Hi'],
        ])->assertSuccessful();

        expect(systemTextOfRequest())->toContain($present)->not->toContain($absent);
    })->with([
        'only a provider prompt' => ['Write plain text.', null, '# PROVIDER PROMPT', '# MODEL PROMPT'],
        'only a model prompt' => ['', 'Keep replies short.', '# MODEL PROMPT', '# PROVIDER PROMPT'],
    ]);

    it('sends both prompts when the assistant reacts to an image they made, but not to the writer of its description', function () {
        [$user, $assistant, $conversation] = setUpAgentAssistant('assistant');
        configureImageGenModel($user, $assistant, 'https://fake-image-gen.test/images');
        writeModelPrompts();
        Http::fake([
            'fake-llm.test/*' => Http::sequence()->push(finalAnswerResponse('a detailed fox'))->push(finalAnswerResponse('Look at them!')),
            'fake-image-gen.test/*' => Http::response(imageGenHttpResponse()),
        ]);

        $this->actingAs($user)->postJson(route('conversations.sendMessage', ['assistant' => $assistant->id, 'conversation' => $conversation->id]), [
            'message' => ['content' => '/create-image a fox'],
        ])->assertSuccessful();

        $systemTexts = Http::recorded(fn ($request) => str_contains($request->url(), 'fake-llm.test'))
            ->map(fn (array $exchange) => collect($exchange[0]['messages'])->firstWhere('role', 'system')['content'])
            ->values();
        expect($systemTexts)->toHaveCount(2)
            ->and($systemTexts[0])->not->toContain('# PROVIDER PROMPT')->not->toContain('# MODEL PROMPT')
            ->and($systemTexts[1])->toContain(MODEL_PROMPT_SECTIONS);
    });
});

describe('description writers', function () {
    it('leaves both prompts out', function (string $enhancer) {
        [, , $conversation] = setUpAgentAssistant('assistant');
        writeModelPrompts();
        fakeTurn(finalAnswerResponse('a library'));

        app($enhancer)->enhance('the library', $conversation->assistantUser(), $conversation);

        expect(systemTextOfRequest())->not->toContain('# PROVIDER PROMPT')->not->toContain('# MODEL PROMPT');
    })->with([
        'image' => ImageGenPromptEnhancer::class,
        'video' => VideoGenPromptEnhancer::class,
        'avatar background' => AvatarBackgroundPromptEnhancer::class,
    ]);
});

describe('world', function () {
    it('sends both prompts when a resident decides what to do', function () {
        $scenario = worldStateScenario(fakeReply: false);
        [$user, , , $region, $resident, $session] = $scenario;
        $resident->update(['behavior' => 'autonomous']);
        writeModelPrompts();
        fakeTurn(finalAnswerResponse('(Quiet) *stays put*'));

        $this->actingAs($user)->postJson(route('worlds.sessions.residents.decisions.store', [$region->world_id, $session->id, $resident->id]), [
            'positions' => ['user' => ['x' => 8, 'y' => 0, 'z' => -8], 'residents' => [$resident->id => ['x' => 5, 'y' => 0, 'z' => -3]]],
        ])->assertCreated();

        expect(systemTextOfRequest())->toContain(MODEL_PROMPT_SECTIONS);
    });

    it('sends both prompts when residents talk to each other', function () {
        $scenario = worldStateScenario(fakeReply: false);
        [$user, $assistant, , $region, $resident, $session] = $scenario;
        $mara = addSecondResident($scenario);
        $conversation = Conversation::factory()->betweenAssistants($assistant, $mara->assistant)->forWorldSession($session)->create();
        writeModelPrompts();
        fakeTurn(finalAnswerResponse('Nice view.'));

        $this->actingAs($user)->postJson(route('worlds.sessions.conversations.turns.store', [$region->world_id, $session->id, $conversation->id]), [
            'positions' => ['user' => ['x' => 8, 'y' => 0, 'z' => -8], 'residents' => [$resident->id => ['x' => 5, 'y' => 0, 'z' => -3], $mara->id => ['x' => 6, 'y' => 0, 'z' => -3]]],
        ])->assertSuccessful();

        expect(systemTextOfRequest())->toContain(MODEL_PROMPT_SECTIONS);
    });

    it('sends both prompts when the creator makes a resident start a conversation', function () {
        $scenario = worldStateScenario(fakeReply: false);
        [$user, , , $region, $resident, $session] = $scenario;
        $session->update(['creator_mode_at' => now()]);
        $mara = addSecondResident($scenario);
        writeModelPrompts();
        fakeTurn(finalAnswerResponse('*waves* Mara!'));

        $this->actingAs($user)->postJson(route('worlds.sessions.creator.residents.opening', [$region->world_id, $session->id, $resident->id]), [
            'with' => $mara->id,
        ])->assertSuccessful();

        expect(systemTextOfRequest())->toContain(MODEL_PROMPT_SECTIONS);
    });

    it('sends both prompts when a resident reacts to a creator move', function () {
        [$user, , , $region, $resident, $session] = worldStateScenario(fakeReply: false);
        $session->update(['creator_mode_at' => now()]);
        writeModelPrompts();
        fakeTurn(finalAnswerResponse('*blinks* Where am I?'));

        $this->actingAs($user)->postJson(route('worlds.sessions.creator.residents.reaction', [$region->world_id, $session->id, $resident->id]), [
            'kind' => 'summoned',
            'fromRegionId' => $region->id,
        ])->assertSuccessful();

        expect(systemTextOfRequest())->toContain(MODEL_PROMPT_SECTIONS);
    });

    it('sends both prompts when a resident gives a quest reward', function () {
        [, , $conversation, $region, $resident, $session] = inventoryScenario();
        $conversation->update(['world_session_id' => $session->id]);
        $quest = worldQuest($region->world, ['reward' => ['from' => ['resident' => $resident->id], 'prose' => 'Thank them.']]);
        $run = WorldSessionQuest::factory()->withEnding(['tier' => 'warm', 'scores' => []])
            ->create(['world_session_id' => $session->id, 'quest_id' => $quest->id, 'status' => QuestStatus::Completed]);
        writeModelPrompts();
        fakeTurn(toolCallResponse('reward_1', 'give_reward', ['credits' => 0, 'items' => [], 'line' => 'Thanks.']));

        GiveQuestReward::dispatchSync($run->id);

        expect(systemTextOfRequest())->toContain(MODEL_PROMPT_SECTIONS);
    });
});
