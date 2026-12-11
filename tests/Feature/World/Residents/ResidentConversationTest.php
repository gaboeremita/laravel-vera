<?php

use App\Actions\World\Residents\GenerateResidentConversationTurn;
use App\Enums\AssistantKind;
use App\Enums\ConversationStatus;
use App\Models\Assistants\Assistant;
use App\Models\Assistants\AssistantUser;
use App\Models\Assistants\Pose;
use App\Models\Conversations\Conversation;
use App\Models\Conversations\Message;
use App\Models\Settings;
use App\Models\User;
use App\Models\World\Regions\Region;
use App\Models\World\Residents\WorldResident;
use App\Models\World\Sessions\WorldSession;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Illuminate\Testing\TestResponse;

uses(RefreshDatabase::class);

/**
 * The autonomous scenario plus a second resident, Vera, on the same model.
 *
 * @return array{0: User, 1: Assistant, 2: Conversation, 3: Region, 4: WorldResident, 5: WorldSession, 6: WorldResident}
 */
function twoResidentScenario(): array
{
    $scenario = worldStateScenario(fakeReply: false);
    [$user, $assistant, , $world, $resident] = $scenario;
    $resident->update(['behavior' => 'autonomous']);
    $assistant->update(['name' => 'Yinlin']);

    $vera = Assistant::factory()->create(['name' => 'Vera', 'mode' => 'agent']);
    AssistantUser::factory()->create(['user_id' => $user->id, 'assistant_id' => $vera->id]);
    Settings::create(['user_id' => $user->id, 'assistant_id' => $vera->id, 'data' => Settings::where('user_id', $user->id)->where('assistant_id', $assistant->id)->first()->data]);
    $other = $world->residents()->create(['assistant_id' => $vera->id, 'position' => ['x' => 0, 'y' => 0, 'z' => 0], 'behavior' => 'autonomous']);

    return [...$scenario, $other];
}

function say(Conversation $conversation, Assistant $speaker, string $content, int $secondsAgo = 60): void
{
    $message = $conversation->messages()->create(['role' => 'assistant', 'content' => $content, 'speaker_type' => $speaker->getMorphClass(), 'speaker_id' => $speaker->id]);
    $message->forceFill(['created_at' => now()->subSeconds($secondsAgo)])->save();
}

function residentPositions(array $scenario): array
{
    return [
        'user' => ['x' => 8, 'y' => 0, 'z' => -8],
        'residents' => [$scenario[4]->id => ['x' => 5, 'y' => 0, 'z' => -3], $scenario[6]->id => ['x' => 6, 'y' => 0, 'z' => -3]],
    ];
}

function decide($test, array $scenario): TestResponse
{
    [$user, , , $world, $resident, $session] = $scenario;

    return $test->actingAs($user)->postJson(route('worlds.sessions.residents.decisions.store', [$world->world_id, $session->id, $resident->id]), ['positions' => residentPositions($scenario)]);
}

function takeTurn($test, array $scenario, Conversation $conversation): TestResponse
{
    [$user, , , $world, , $session] = $scenario;

    return $test->actingAs($user)->postJson(route('worlds.sessions.conversations.turns.store', [$world->world_id, $session->id, $conversation->id]), ['positions' => residentPositions($scenario)]);
}

it('tells her who is in the room with her before she decides', function () {
    $scenario = twoResidentScenario();
    fakeTurn(finalAnswerResponse('(Quiet) *stays put*'));

    decide($this, $scenario)->assertCreated();

    expect(sentPrompt())->toContain('Here with you: Vera: about 1 m away from you');
});

it('keeps residents and the user in other rooms out of what she knows and whom she can talk to', function () {
    $scenario = twoResidentScenario();
    [$user, , , $world, $resident, $session, $vera] = $scenario;
    fakeTurn(finalAnswerResponse('(Quiet) *stays put*'));

    $this->actingAs($user)->postJson(route('worlds.sessions.residents.decisions.store', [$world->world_id, $session->id, $resident->id]), ['positions' => [
        'user' => ['x' => -5, 'y' => 0, 'z' => 2],
        'residents' => [$resident->id => ['x' => 5, 'y' => 0, 'z' => -3], $vera->id => ['x' => -2, 'y' => 0, 'z' => 8]],
    ]])->assertCreated();

    expect(collect(Http::recorded()[0][0]['tools'])->firstWhere('function.name', 'talk_to'))->toBeNull()
        ->and(sentPrompt())->toContain('The user is: somewhere out of sight')
        ->not->toContain('Here with you')
        ->not->toContain('Music studio, on the Ground floor, about');
});

it('tells both residents who is in the room on a conversation turn', function () {
    $scenario = twoResidentScenario();
    [, $assistant, , , , $session, $vera] = $scenario;
    $conversation = Conversation::factory()->betweenAssistants($vera->assistant, $assistant)->forWorldSession($session)->create();
    fakeTurn(finalAnswerResponse('Nice view.'));

    takeTurn($this, $scenario, $conversation)->assertSuccessful();

    expect(sentPrompt())->toContain('Here with you: Yinlin: about 1 m away from you')->toContain('The user is: in Pool terrace');
});

it('decides to talk to the user without saving the line before she gets there', function () {
    $scenario = twoResidentScenario();
    fakeTurn(toolCallResponse('call_1', 'talk_to', ['target' => 'user', 'line' => 'Come look at this view.']), finalAnswerResponse('(I miss him) *goes over to him*'));

    decide($this, $scenario)
        ->assertCreated()
        ->assertJsonPath('action.verb', 'talk_to')
        ->assertJsonPath('action.target', 'user')
        ->assertJsonPath('action.line', 'Come look at this view.');

    expect(Message::where('content', 'Come look at this view.')->exists())->toBeFalse();
});

it('decides to talk to a resident without starting the conversation before she gets there', function () {
    $scenario = twoResidentScenario();
    fakeTurn(toolCallResponse('call_1', 'talk_to', ['target' => 'Vera', 'line' => 'Did you hear the organ earlier?']), finalAnswerResponse('(Curious) *walks over to Vera*'));

    decide($this, $scenario)->assertCreated()->assertJsonPath('action.target', (string) $scenario[6]->id);

    expect(Conversation::where('owner_type', (new Assistant)->getMorphClass())->exists())->toBeFalse();
});

it('starts a conversation she owns once she reaches the other resident', function () {
    $scenario = twoResidentScenario();
    [$user, $yinlin, , $world, $resident, $session, $vera] = $scenario;

    $response = $this->actingAs($user)->postJson(route('worlds.sessions.residents.conversations.store', [$world->world_id, $session->id, $resident->id]), ['with' => $vera->id, 'line' => 'Did you hear the organ earlier?'])
        ->assertCreated();

    $conversation = Conversation::findOrFail($response->json('conversationId'));
    expect($conversation->owner->is($yinlin))->toBeTrue()
        ->and($conversation->counterpart->is($vera->assistant))->toBeTrue()
        ->and($conversation->world_session_id)->toBe($session->id)
        ->and($conversation->status)->toBe(ConversationStatus::Active)
        ->and($conversation->messages()->sole()->only(['content', 'speaker_type', 'speaker_id']))->toBe(['content' => 'Did you hear the organ earlier?', 'speaker_type' => $yinlin->getMorphClass(), 'speaker_id' => $yinlin->id]);
});

it('starts a conversation with an opening line of any length', function () {
    $scenario = twoResidentScenario();
    [$user, , , $world, $resident, $session, $vera] = $scenario;
    $line = trim(str_repeat('Tell me, Vera, why the archive hums at night. ', 40));

    $response = $this->actingAs($user)->postJson(route('worlds.sessions.residents.conversations.store', [$world->world_id, $session->id, $resident->id]), ['with' => $vera->id, 'line' => $line])
        ->assertCreated();

    expect(Conversation::findOrFail($response->json('conversationId'))->messages()->sole()->content)->toBe($line);
});

it('keeps a resident from starting a conversation with herself', function () {
    $scenario = twoResidentScenario();
    [$user, , , $world, $resident, $session] = $scenario;

    $this->actingAs($user)->postJson(route('worlds.sessions.residents.conversations.store', [$world->world_id, $session->id, $resident->id]), ['with' => $resident->id, 'line' => 'Hello, me.'])->assertNotFound();
});

it('resumes the pair\'s one conversation whoever starts talking', function () {
    $scenario = twoResidentScenario();
    [$user, $yinlin, , $world, $resident, $session, $vera] = $scenario;
    $stopped = Conversation::factory()->betweenAssistants($vera->assistant, $yinlin)->forWorldSession($session)->create(['status' => ConversationStatus::Paused]);

    $this->actingAs($user)->postJson(route('worlds.sessions.residents.conversations.store', [$world->world_id, $session->id, $resident->id]), ['with' => $vera->id, 'line' => 'About earlier…'])
        ->assertCreated()
        ->assertJsonPath('conversationId', $stopped->id);

    expect($stopped->fresh()->status)->toBe(ConversationStatus::Active)
        ->and(Conversation::whereNotNull('world_session_id')->count())->toBe(1);
});

it('offers only residents who are free to talk', function () {
    $scenario = twoResidentScenario();
    [, , , , , $session, $vera] = $scenario;
    Conversation::factory()->betweenAssistants($vera->assistant, Assistant::factory()->create())->forWorldSession($session)->create();
    fakeTurn(finalAnswerResponse('(Quiet) *stays put*'));

    decide($this, $scenario)->assertCreated();

    expect(json_encode(Http::recorded()[0][0]['tools']))->not->toContain('"Vera"');
});

it('keeps her from talking to the user while the user is busy with someone else', function () {
    $scenario = twoResidentScenario();
    [$user, , , $world, $resident, $session, $vera] = $scenario;
    fakeTurn(finalAnswerResponse('(He is busy) *waits*'));

    $this->actingAs($user)->postJson(route('worlds.sessions.residents.decisions.store', [$world->world_id, $session->id, $resident->id]), [
        'positions' => residentPositions($scenario),
        'userBusyWith' => $vera->id,
    ])->assertCreated();

    $talkTo = collect(Http::recorded()[0][0]['tools'])->firstWhere('function.name', 'talk_to');
    expect($talkTo['function']['parameters']['properties']['target']['enum'])->not->toContain('user')
        ->and(sentPrompt())->toContain(', busy talking with Vera');
});

it('refuses to start a conversation with a resident who is talking with someone else', function () {
    $scenario = twoResidentScenario();
    [$user, , , $world, $resident, $session, $vera] = $scenario;
    Conversation::factory()->betweenAssistants($vera->assistant, Assistant::factory()->create())->forWorldSession($session)->create();

    $this->actingAs($user)->postJson(route('worlds.sessions.residents.conversations.store', [$world->world_id, $session->id, $resident->id]), ['with' => $vera->id, 'line' => 'Vera?'])
        ->assertStatus(409);

    expect(Conversation::whereMorphedTo('owner', $resident->assistant)->exists())->toBeFalse();
});

it('leaves residents the world reports busy out of talk_to and says who they are with', function () {
    $scenario = twoResidentScenario();
    [$user, , , $world, $resident, $session, $vera] = $scenario;
    fakeTurn(finalAnswerResponse('(Busy room) *stays put*'));

    $this->actingAs($user)->postJson(route('worlds.sessions.residents.decisions.store', [$world->world_id, $session->id, $resident->id]), [
        'positions' => residentPositions($scenario),
        'busyResidents' => [['id' => $vera->id, 'talkingWith' => $resident->id]],
    ])->assertCreated();

    $talkTo = collect(Http::recorded()[0][0]['tools'])->firstWhere('function.name', 'talk_to');
    expect($talkTo['function']['parameters']['properties']['target']['enum'])->not->toContain('Vera')
        ->and(sentPrompt())->toContain('Vera: about 1 m away from you, busy with you');
});

it('answers with the resident who did not speak last', function () {
    $scenario = twoResidentScenario();
    [, $yinlin, , , , $session, $vera] = $scenario;
    $conversation = Conversation::factory()->betweenAssistants($yinlin, $vera->assistant)->forWorldSession($session)->create(['resumed_at' => now()->subMinute()]);
    say($conversation, $yinlin, 'Did you hear the organ?', 10);
    fakeTurn(finalAnswerResponse('I did, it was lovely.'));

    takeTurn($this, $scenario, $conversation)
        ->assertSuccessful()
        ->assertJsonPath('status', 'spoke')
        ->assertJsonPath('message.residentId', $vera->id)
        ->assertJsonPath('message.content', 'I did, it was lovely.');

    expect(sentPrompt())->toContain('You are talking with Yinlin in person');
});

it('plays the pose she picks with her line and drops tags she made up', function () {
    $scenario = twoResidentScenario();
    [, $yinlin, , , , $session, $vera] = $scenario;
    $vera->assistant->update(['portrait_type' => 'avatar3d']);
    Pose::factory()->create(['assistant_id' => $vera->assistant_id, 'name' => 'laugh']);
    $conversation = Conversation::factory()->betweenAssistants($yinlin, $vera->assistant)->forWorldSession($session)->create();
    say($conversation, $yinlin, 'Did you hear the organ?', 10);
    fakeTurn(finalAnswerResponse("[amused]\n\n[pose: laugh] I did, it was lovely."));

    takeTurn($this, $scenario, $conversation)
        ->assertSuccessful()
        ->assertJsonPath('message.content', 'I did, it was lovely.')
        ->assertJsonPath('message.pose', 'laugh');

    expect(sentPrompt())->toContain('Use [pose: <exact pose name>] to select a pose')
        ->and(Message::latest('id')->first()->expression)->toBe(['pose' => 'laugh', 'tags' => ['pose' => ['laugh'], 'stray' => ['amused']]]);
});

it('cleans the line she opens with and hands back its pose', function () {
    $scenario = twoResidentScenario();
    $scenario[1]->update(['portrait_type' => 'avatar3d']);
    Pose::factory()->create(['assistant_id' => $scenario[1]->id, 'name' => 'wave']);
    fakeTurn(toolCallResponse('call_1', 'talk_to', ['target' => 'user', 'line' => '[thoughtful] [pose: wave] Come look at this view.']), finalAnswerResponse('(I miss him) *goes over to him*'));

    decide($this, $scenario)
        ->assertCreated()
        ->assertJsonPath('action.line', 'Come look at this view.')
        ->assertJsonPath('action.pose', 'wave')
        ->assertJsonPath('action.expression', ['pose' => 'wave', 'action' => ['verb' => 'talk_to', 'target' => 'user'], 'tags' => ['pose' => ['wave'], 'stray' => ['thoughtful']]]);

    expect(Message::latest('id')->first()->expression['action']['verb'])->toBe('talk_to');
});

it('records how she said the line she opens with once she has said it', function () {
    $scenario = twoResidentScenario();
    [$user, , , $world, $resident, $session, $vera] = $scenario;
    $expression = ['pose' => 'greeting', 'action' => ['verb' => 'talk_to', 'target' => (string) $vera->id]];

    $response = $this->actingAs($user)->postJson(route('worlds.sessions.residents.conversations.store', [$world->world_id, $session->id, $resident->id]), ['with' => $vera->id, 'line' => 'Vera!', 'expression' => $expression])
        ->assertCreated();

    expect(Conversation::findOrFail($response->json('conversationId'))->messages()->sole()->expression)->toBe($expression);
});

it('waits at least five seconds between lines', function () {
    $scenario = twoResidentScenario();
    [, $yinlin, , , , $session, $vera] = $scenario;
    $conversation = Conversation::factory()->betweenAssistants($yinlin, $vera->assistant)->forWorldSession($session)->create();
    say($conversation, $yinlin, 'Hi.', 1);
    Http::fake();

    takeTurn($this, $scenario, $conversation)->assertStatus(429)->assertJsonPath('status', 'wait');

    Http::assertNothingSent();
});

it('stops the conversation after ten lines each in one sitting', function () {
    $scenario = twoResidentScenario();
    [, $yinlin, , , , $session, $vera] = $scenario;
    $conversation = Conversation::factory()->betweenAssistants($yinlin, $vera->assistant)->forWorldSession($session)->create(['resumed_at' => now()->subHour()]);
    foreach (range(1, GenerateResidentConversationTurn::LINES_PER_SITTING * 2) as $index) {
        $speaker = $index % 2 === 1 ? $yinlin : $vera->assistant;
        say($conversation, $speaker, "Line {$index}", 1800);
    }
    Http::fake();

    takeTurn($this, $scenario, $conversation)->assertSuccessful()->assertJsonPath('status', 'paused');

    expect($conversation->fresh()->status)->toBe(ConversationStatus::Paused);
    Http::assertNothingSent();
});

it('stops the conversation when the speaker stops it', function () {
    $scenario = twoResidentScenario();
    [, $yinlin, , , , $session, $vera] = $scenario;
    $conversation = Conversation::factory()->betweenAssistants($yinlin, $vera->assistant)->forWorldSession($session)->create();
    say($conversation, $yinlin, 'Anyway.');
    fakeTurn(toolCallResponse('call_1', 'stop_conversation', []), finalAnswerResponse('Talk later, then.'));

    takeTurn($this, $scenario, $conversation)->assertSuccessful()->assertJsonPath('status', 'paused')->assertJsonPath('message.content', 'Talk later, then.');

    expect($conversation->fresh()->status)->toBe(ConversationStatus::Paused);
});

it('lets the user stop a conversation and listen in on one', function () {
    $scenario = twoResidentScenario();
    [$user, $yinlin, , $world, , $session, $vera] = $scenario;
    $conversation = Conversation::factory()->betweenAssistants($yinlin, $vera->assistant)->forWorldSession($session)->create();
    say($conversation, $yinlin, 'Hi.');
    $params = [$world->world_id, $session->id, $conversation->id];

    $this->actingAs($user)->postJson(route('worlds.sessions.conversations.observers.store', $params))->assertCreated();
    $this->actingAs($user)->getJson(route('worlds.sessions.conversations.show', $params))
        ->assertSuccessful()
        ->assertJsonPath('data.messages.0.speaker.name', 'Yinlin')
        ->assertJsonPath('data.messages.0.content', 'Hi.');
    $this->actingAs($user)->postJson(route('worlds.sessions.conversations.pause', $params))->assertSuccessful()->assertJsonPath('status', 'paused');

    expect($conversation->observers()->sole()->observer->is($user))->toBeTrue()
        ->and($conversation->fresh()->status)->toBe(ConversationStatus::Paused);
});

it('reads a conversation back in the order its lines were said', function () {
    $scenario = twoResidentScenario();
    [$user, $yinlin, , $world, , $session, $vera] = $scenario;
    $conversation = Conversation::factory()->betweenAssistants($yinlin, $vera->assistant)->forWorldSession($session)->create();
    $first = $conversation->messages()->create(['role' => 'assistant', 'content' => 'First.', 'speaker_type' => $yinlin->getMorphClass(), 'speaker_id' => $yinlin->id]);
    $conversation->messages()->create(['role' => 'assistant', 'content' => 'Second.', 'speaker_type' => $vera->assistant->getMorphClass(), 'speaker_id' => $vera->assistant->id]);
    // Postgres returns rows in storage order unless asked; a rewritten row moves to the end of the table.
    $first->forceFill(['content' => 'First!'])->save();

    $this->actingAs($user)->getJson(route('worlds.sessions.conversations.show', [$world->world_id, $session->id, $conversation->id]))
        ->assertSuccessful()
        ->assertJsonPath('data.messages.0.content', 'First!')
        ->assertJsonPath('data.messages.1.content', 'Second.');
});

it('leaves tool calls out when reading a conversation back', function () {
    $scenario = twoResidentScenario();
    [$user, $yinlin, , $world, , $session, $vera] = $scenario;
    $conversation = Conversation::factory()->betweenAssistants($yinlin, $vera->assistant)->forWorldSession($session)->create();
    $conversation->messages()->create(['role' => 'tool_call', 'content' => null]);
    say($conversation, $yinlin, 'Hello.');

    $this->actingAs($user)->getJson(route('worlds.sessions.conversations.show', [$world->world_id, $session->id, $conversation->id]))
        ->assertSuccessful()
        ->assertJsonCount(1, 'data.messages')
        ->assertJsonPath('data.messages.0.content', 'Hello.');
});

it('keeps other users out of a world conversation', function () {
    $scenario = twoResidentScenario();
    [, $yinlin, , $world, , $session, $vera] = $scenario;
    $conversation = Conversation::factory()->betweenAssistants($yinlin, $vera->assistant)->forWorldSession($session)->create();

    $this->actingAs(User::factory()->create())->postJson(route('worlds.sessions.conversations.pause', [$world->world_id, $session->id, $conversation->id]))->assertNotFound();
});

it('reminds her of her conversations with others when she talks to the user', function () {
    $scenario = twoResidentScenario();
    [, $yinlin, , , $resident, $session, $vera] = $scenario;
    $conversation = Conversation::factory()->betweenAssistants($yinlin, $vera->assistant)->forWorldSession($session)->create();
    say($conversation, $vera->assistant, 'The keytars are his.');
    Http::fake(['fake-llm.test/*' => Http::response(finalAnswerResponse('Hi.'))]);

    sendWorldMessage($this, $scenario, residentPositions($scenario))->assertSuccessful();

    expect(sentPrompt())->toContain("With Vera:\nVera: The keytars are his.")
        ->not->toContain('With the user:');
});

it('leaves empty lines out of her conversations with others', function () {
    $scenario = twoResidentScenario();
    [, $yinlin, , , , $session, $vera] = $scenario;
    $conversation = Conversation::factory()->betweenAssistants($yinlin, $vera->assistant)->forWorldSession($session)->create();
    say($conversation, $vera->assistant, 'The keytars are his.');
    foreach (range(1, 6) as $index) {
        say($conversation, $index % 2 === 0 ? $vera->assistant : $yinlin, '');
    }
    Http::fake(['fake-llm.test/*' => Http::response(finalAnswerResponse('Hi.'))]);

    sendWorldMessage($this, $scenario, residentPositions($scenario))->assertSuccessful();

    expect(sentPrompt())->toContain("With Vera:\nVera: The keytars are his.")
        ->not->toMatch('/^(you|Vera): *$/m');
});

it('reminds her of her conversations with others in conversation mode and on Discord', function () {
    $scenario = twoResidentScenario();
    [$user, $yinlin, $userChat, , , $session, $vera] = $scenario;
    $userChat->update(['world_session_id' => $session->id, 'discord_channel_id' => 'dm-1']);
    $conversation = Conversation::factory()->betweenAssistants($yinlin, $vera->assistant)->forWorldSession($session)->create();
    say($conversation, $vera->assistant, 'The keytars are his.');
    Http::fake(['fake-llm.test/*' => Http::response(finalAnswerResponse('Hi.'))]);

    $this->actingAs($user)->postJson(route('conversations.sendMessage', ['assistant' => $yinlin->id, 'conversation' => $userChat->id]), ['message' => ['content' => 'What did Vera say?']])->assertSuccessful();
    expect(sentPrompt())->toContain("With Vera:\nVera: The keytars are his.");

    $this->postJson(route('conversations.sendDiscordMessage', $yinlin), ['channel_id' => 'dm-1', 'content' => 'What did Vera say?'])->assertSuccessful();
    expect(sentPrompt())->toContain("With Vera:\nVera: The keytars are his.");
});

it('reminds her of what the user told her when she talks to another resident', function () {
    $scenario = twoResidentScenario();
    [, $yinlin, , , , $session, $vera] = $scenario;
    $userChat = Conversation::withResident($session, $vera);
    $userChat->messages()->create(['role' => 'user', 'content' => 'Careful with Yinlin, she is jealous of you.']);
    $userChat->messages()->create(['role' => 'assistant', 'content' => 'Noted.']);
    $conversation = Conversation::factory()->betweenAssistants($yinlin, $vera->assistant)->forWorldSession($session)->create(['resumed_at' => now()->subMinute()]);
    say($conversation, $yinlin, 'Did you hear the organ?', 10);
    fakeTurn(finalAnswerResponse('I did.'));

    takeTurn($this, $scenario, $conversation)->assertSuccessful()->assertJsonPath('status', 'spoke');

    expect(sentPrompt())->toContain("With the user:\nthe user: Careful with Yinlin, she is jealous of you.\nyou: Noted.");
});

it('leaves the conversation she is in out of her other conversations', function () {
    $scenario = twoResidentScenario();
    [, $yinlin, , , , $session, $vera] = $scenario;
    $conversation = Conversation::factory()->betweenAssistants($yinlin, $vera->assistant)->forWorldSession($session)->create(['resumed_at' => now()->subMinute()]);
    say($conversation, $yinlin, 'Did you hear the organ?', 10);
    fakeTurn(finalAnswerResponse('I did.'));

    takeTurn($this, $scenario, $conversation)->assertSuccessful()->assertJsonPath('status', 'spoke');

    expect(sentPrompt())->not->toContain('With Yinlin:');
});

it('stops a conversation with an NPC after four lines each', function () {
    $scenario = twoResidentScenario();
    [, $yinlin, , , , $session, $vera] = $scenario;
    $vera->assistant->update(['kind' => AssistantKind::WorldNpc]);
    $conversation = Conversation::factory()->betweenAssistants($yinlin, $vera->assistant)->forWorldSession($session)->create(['resumed_at' => now()->subHour()]);
    foreach (range(1, GenerateResidentConversationTurn::NPC_LINES_PER_SITTING * 2) as $index) {
        say($conversation, $index % 2 === 1 ? $yinlin : $vera->assistant, "Line {$index}", 1800);
    }
    Http::fake();

    takeTurn($this, $scenario, $conversation)->assertSuccessful()->assertJsonPath('status', 'paused');

    Http::assertNothingSent();
});

it('waits five minutes after talking with an NPC before offering NPCs to talk to again', function (int $minutesAgo, bool $offered) {
    $scenario = twoResidentScenario();
    [, $yinlin, , , , $session, $vera] = $scenario;
    $vera->assistant->update(['kind' => AssistantKind::WorldNpc]);
    $conversation = Conversation::factory()->betweenAssistants($yinlin, $vera->assistant)->forWorldSession($session)->create(['status' => ConversationStatus::Paused]);
    $conversation->forceFill(['created_at' => now()->subMinutes($minutesAgo), 'updated_at' => now()->subMinutes($minutesAgo)])->save();
    fakeTurn(finalAnswerResponse('(Quiet) *stays put*'));

    decide($this, $scenario)->assertCreated();

    $talkTo = collect(Http::recorded()[0][0]['tools'])->firstWhere('function.name', 'talk_to');
    expect(in_array('Vera', $talkTo['function']['parameters']['properties']['target']['enum'], true))->toBe($offered);
})->with([
    'a minute ago' => [1, false],
    'ten minutes ago' => [10, true],
]);
