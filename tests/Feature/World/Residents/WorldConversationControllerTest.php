<?php

use App\Models\Conversations\Conversation;
use App\Models\User;
use App\Models\World\Regions\Region;
use App\Models\World\Sessions\WorldSession;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;

uses(RefreshDatabase::class);

it('starts the player\'s chat with a resident in the session, with the resident\'s opening line', function () {
    [$user, , , $region, $resident, $session] = worldStateScenario(fakeReply: false);
    $resident->update(['opening_message' => 'You again.']);

    $response = $this->actingAs($user)->postJson(route('worlds.sessions.residents.chat.store', [$region->world_id, $session->id, $resident->id]))->assertCreated();

    $conversation = Conversation::findOrFail($response->json('id'));
    expect($conversation->world_session_id)->toBe($session->id)
        ->and($conversation->messages()->sole()->content)->toBe('You again.');
});

it('picks up the same chat the next time, without a second opening line', function () {
    [$user, , , $region, $resident, $session] = worldStateScenario(fakeReply: false);
    $route = route('worlds.sessions.residents.chat.store', [$region->world_id, $session->id, $resident->id]);

    $firstId = $this->actingAs($user)->postJson($route)->assertCreated()->json('id');
    $this->postJson($route)->assertCreated()->assertJsonPath('id', $firstId);

    expect(Conversation::findOrFail($firstId)->messages()->count())->toBe(1);
});

it('keeps a separate chat for each session', function () {
    [$user, , , $region, $resident, $session] = worldStateScenario(fakeReply: false);
    $otherSession = WorldSession::factory()->create(['world_user_id' => $session->world_user_id, 'region_id' => $region->id]);

    $firstId = $this->actingAs($user)->postJson(route('worlds.sessions.residents.chat.store', [$region->world_id, $session->id, $resident->id]))->json('id');
    $secondId = $this->postJson(route('worlds.sessions.residents.chat.store', [$region->world_id, $otherSession->id, $resident->id]))->assertCreated()->json('id');

    expect($secondId)->not->toBe($firstId);
});

it('still says the opening line when the creator set the resident\'s sentiments before the first chat', function () {
    [$user, , , $region, $resident, $session] = worldStateScenario(fakeReply: false);
    $region->world->update(['sentiment_definitions' => [['name' => 'trust', 'description' => 'How much they trust the user.']]]);
    $resident->update(['opening_message' => 'You again.']);
    $session->update(['creator_mode_at' => now()]);

    $this->actingAs($user)->putJson(route('worlds.sessions.creator.residents.sentiments.update', [$region->world_id, $session->id, $resident->id]), ['values' => ['trust' => 4]])->assertSuccessful();
    $response = $this->postJson(route('worlds.sessions.residents.chat.store', [$region->world_id, $session->id, $resident->id]))->assertCreated();

    expect(Conversation::findOrFail($response->json('id'))->messages()->sole()->content)->toBe('You again.');
});

it('refuses a resident of another world of the same user, and a session of another world', function (string $mismatch) {
    [$user, $assistant, , $region, $resident, $session] = worldStateScenario(fakeReply: false);
    $otherRegion = Region::factory()->forUser($user)->create();
    $elsewhere = $otherRegion->residents()->create(['assistant_id' => $assistant->id, 'position' => ['x' => 0, 'y' => 0, 'z' => 0], 'behavior' => 'stationary']);

    $parameters = $mismatch === 'resident' ? [$region->world_id, $session->id, $elsewhere->id] : [$otherRegion->world_id, $session->id, $elsewhere->id];

    $this->actingAs($user)->postJson(route('worlds.sessions.residents.chat.store', $parameters))->assertNotFound();
    expect(Conversation::whereNotNull('world_session_id')->exists())->toBeFalse();
})->with(['resident', 'session']);

it('refuses another user\'s session', function () {
    [, , , $region, $resident, $session] = worldStateScenario(fakeReply: false);
    $stranger = User::factory()->create();
    $region->world->users()->attach($stranger);

    $this->actingAs($stranger)->postJson(route('worlds.sessions.residents.chat.store', [$region->world_id, $session->id, $resident->id]))->assertNotFound();
});

it('refuses a message without the region the player is in', function () {
    Http::fake();
    [$user, , , $region, $resident, $session] = worldStateScenario(fakeReply: false);

    $this->actingAs($user)->postJson(route('worlds.sessions.residents.chat.messages.store', [$region->world_id, $session->id, $resident->id]), ['message' => ['content' => 'Hi.']])
        ->assertUnprocessable()
        ->assertJsonValidationErrors('regionId');
    Http::assertNothingSent();
});
