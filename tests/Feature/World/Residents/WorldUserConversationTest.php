<?php

use App\Models\Conversations\Message;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;

uses(RefreshDatabase::class);

function nearbyPositions(array $scenario): array
{
    return ['user' => ['x' => 5, 'y' => 0, 'z' => -3], 'residents' => [$scenario[4]->id => ['x' => 5, 'y' => 0, 'z' => -4]]];
}

it('tells a resident the user is the one talking with them', function () {
    $scenario = worldStateScenario();

    sendWorldMessage($this, $scenario, nearbyPositions($scenario))->assertOk();

    expect(promptOfRequest())
        ->toContain('Every message in this conversation comes from the user, and your replies go to the user.')
        ->toContain(', talking with you');
});

it('leaves the user out of who a resident is talking with when they decide on their own', function () {
    $scenario = worldStateScenario(fakeReply: false);
    [$user, , , $region, $resident, $session] = $scenario;
    $resident->update(['behavior' => 'autonomous']);
    fakeTurn(finalAnswerResponse('(Quiet) *stays put*'));

    $this->actingAs($user)->postJson(route('worlds.sessions.residents.decisions.store', [$region->world_id, $session->id, $resident->id]), [
        'positions' => nearbyPositions($scenario),
    ])->assertCreated();

    expect(sentPrompt())
        ->not->toContain('Every message in this conversation comes from the user')
        ->not->toContain(', talking with you');
});

it('keeps a resident\'s idle lines in the chat and out of what their model reads back', function () {
    $scenario = worldStateScenario();
    $conversation = $scenario[2];
    $conversation->messages()->create(['role' => 'user', 'content' => 'Nice evening.']);
    $conversation->messages()->create(['role' => 'assistant', 'content' => 'It is.']);
    $idle = $conversation->messages()->create(['role' => 'assistant', 'source' => 'idle', 'content' => '(Heartbeat is close) *leans against Heartbeat*']);

    sendWorldMessage($this, $scenario, nearbyPositions($scenario))->assertOk();

    $history = collect(Http::recorded()[0][0]['messages'])->pluck('content')->map(fn (mixed $content) => is_array($content) ? json_encode($content) : (string) $content)->implode("\n");
    expect($history)->toContain('It is.')->not->toContain('leans against Heartbeat')
        ->and(Message::find($idle->id))->not->toBeNull();
});
