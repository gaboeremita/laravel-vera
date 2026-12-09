<?php

use App\Models\Assistants\Assistant;
use App\Models\Assistants\AssistantUser;
use App\Models\Conversations\Conversation;
use App\Models\World\Regions\Region;
use App\Models\User;
use App\Models\World\Sessions\WorldSession;
use App\Models\World\WorldUser;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

function setUpWorldSessionAssistant(): array
{
    $user = User::factory()->create();
    $world = Region::factory()->forUser($user)->create();
    $worldUser = WorldUser::where('world_id', $world->world_id)->where('user_id', $user->id)->firstOrFail();
    $assistant = Assistant::factory()->create();
    AssistantUser::factory()->create(['user_id' => $user->id, 'assistant_id' => $assistant->id]);
    $world->residents()->create(['assistant_id' => $assistant->id, 'position' => ['x' => 0, 'y' => 0, 'z' => 0], 'behavior' => 'stationary']);

    return [$user, $world, $worldUser, $assistant];
}

it('creates a conversation scoped to a world session', function () {
    [$user, $world, $worldUser, $assistant] = setUpWorldSessionAssistant();
    $session = WorldSession::factory()->for($worldUser)->create();

    $response = $this->actingAs($user)->postJson(route('conversations.store', $assistant), [
        'worldId' => $world->world_id, 'regionId' => $world->id,
        'worldSessionId' => $session->id,
    ])->assertCreated();

    $conversation = Conversation::findOrFail($response->json('id'));
    expect($conversation->world_session_id)->toBe($session->id);
});

it('requires the world when a world session is given', function () {
    [$user, , $worldUser, $assistant] = setUpWorldSessionAssistant();
    $session = WorldSession::factory()->for($worldUser)->create();

    $this->actingAs($user)->postJson(route('conversations.store', $assistant), [
        'worldSessionId' => $session->id,
    ])->assertUnprocessable()->assertJsonValidationErrors('worldId');
});

it('refuses a world the user does not have', function () {
    [$user, , , $assistant] = setUpWorldSessionAssistant();
    $otherWorld = Region::factory()->forUser(User::factory()->create())->create();

    $this->actingAs($user)->postJson(route('conversations.store', $assistant), [
        'worldId' => $otherWorld->world_id,
    ])->assertNotFound();
});

it('finds the same session-scoped conversation on a repeat store call', function () {
    [$user, $world, $worldUser, $assistant] = setUpWorldSessionAssistant();
    $session = WorldSession::factory()->for($worldUser)->create();

    $first = $this->actingAs($user)->postJson(route('conversations.store', $assistant), [
        'worldId' => $world->world_id, 'regionId' => $world->id,
        'worldSessionId' => $session->id,
    ])->assertCreated();

    $second = $this->actingAs($user)->postJson(route('conversations.store', $assistant), [
        'worldId' => $world->world_id, 'regionId' => $world->id,
        'worldSessionId' => $session->id,
    ])->assertCreated();

    expect($second->json('id'))->toBe($first->json('id'));
});

it('creates a separate conversation for a different session with the same resident', function () {
    [$user, $world, $worldUser, $assistant] = setUpWorldSessionAssistant();
    $sessionOne = WorldSession::factory()->for($worldUser)->create();
    $sessionTwo = WorldSession::factory()->for($worldUser)->create();

    $first = $this->actingAs($user)->postJson(route('conversations.store', $assistant), [
        'worldId' => $world->world_id, 'regionId' => $world->id,
        'worldSessionId' => $sessionOne->id,
    ])->assertCreated();

    $second = $this->actingAs($user)->postJson(route('conversations.store', $assistant), [
        'worldId' => $world->world_id, 'regionId' => $world->id,
        'worldSessionId' => $sessionTwo->id,
    ])->assertCreated();

    expect($second->json('id'))->not->toBe($first->json('id'));
});

it('filters the conversations index by worldSessionId', function () {
    [$user, $world, $worldUser, $assistant] = setUpWorldSessionAssistant();
    $sessionOne = WorldSession::factory()->for($worldUser)->create();
    $sessionTwo = WorldSession::factory()->for($worldUser)->create();

    $assistantUser = AssistantUser::where('assistant_id', $assistant->id)->where('user_id', $user->id)->firstOrFail();
    $conversationOne = Conversation::factory()->forAssistantUser($assistantUser)->forWorldSession($sessionOne)->create();
    Conversation::factory()->forAssistantUser($assistantUser)->forWorldSession($sessionTwo)->create();
    Conversation::factory()->forAssistantUser($assistantUser)->create();

    $response = $this->actingAs($user)->getJson(route('conversations.index', ['assistant' => $assistant->id, 'worldSessionId' => $sessionOne->id]))
        ->assertSuccessful();

    $response->assertJsonCount(1)->assertJsonPath('0.id', $conversationOne->id);
});
