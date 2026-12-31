<?php

use App\Models\User;
use App\Models\World\Regions\Region;
use App\Models\World\Sessions\WorldSessionResident;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

it('stores a resident state and returns it with the sessions', function () {
    [$user, , , $world, $resident, $session] = worldStateScenario();
    $state = [
        'position' => ['x' => 5, 'y' => 0.2, 'z' => -5],
        'rotation' => ['y' => 1.5],
        'spotId' => 'pool-lounger-1-seat',
        'activityId' => 'recline',
        'posture' => 'reclining',
        'exitPosition' => ['x' => 5, 'y' => 0, 'z' => -4.2],
    ];

    $this->actingAs($user)->putJson(route('worlds.sessions.residents.state.update', [$world->world_id, $session->id, $resident->id]), ['regionId' => $world->id, ...$state])->assertNoContent();
    $this->actingAs($user)->putJson(route('worlds.sessions.residents.state.update', [$world->world_id, $session->id, $resident->id]), ['regionId' => $world->id, ...$state])->assertNoContent();

    expect(WorldSessionResident::where('world_resident_id', $resident->id)->count())->toBe(1);

    $this->actingAs($user)->getJson(route('worlds.sessions.index', $world->world_id))
        ->assertSuccessful()
        ->assertJsonPath("0.residentStates.{$resident->id}", ['regionId' => $world->id, ...$state]);
});

it('keeps other users out of a session state', function () {
    [, , , $world, $resident, $session] = worldStateScenario();
    $stranger = User::factory()->create();
    $world->world->users()->attach($stranger);

    $this->actingAs($stranger)->putJson(route('worlds.sessions.residents.state.update', [$world->world_id, $session->id, $resident->id]), [
        'regionId' => $world->id,
        'position' => ['x' => 0, 'y' => 0, 'z' => 0],
    ])->assertNotFound();
});

it('rejects a resident from another world', function () {
    [$user, , , $world, , $session] = worldStateScenario();
    $otherWorld = Region::factory()->forUser($user)->create();
    $otherResident = $otherWorld->residents()->create(['assistant_id' => $world->residents()->first()->assistant_id, 'position' => ['x' => 0, 'y' => 0, 'z' => 0], 'behavior' => 'stationary']);

    $this->actingAs($user)->putJson(route('worlds.sessions.residents.state.update', [$world->world_id, $session->id, $otherResident->id]), [
        'regionId' => $world->id,
        'position' => ['x' => 0, 'y' => 0, 'z' => 0],
    ])->assertNotFound();
});

it('refuses a state whose position or exit position is missing an axis', function (array $points, string $field) {
    [$user, , , $world, $resident, $session] = worldStateScenario();

    $this->actingAs($user)->putJson(route('worlds.sessions.residents.state.update', [$world->world_id, $session->id, $resident->id]), ['regionId' => $world->id, ...$points])
        ->assertUnprocessable()
        ->assertJsonValidationErrors($field);

    expect(WorldSessionResident::where('world_resident_id', $resident->id)->exists())->toBeFalse();
})->with([
    'position' => [['position' => ['x' => 5, 'z' => -5]], 'position'],
    'exit position' => [['position' => ['x' => 5, 'y' => 0, 'z' => -5], 'exitPosition' => ['x' => 5]], 'exitPosition'],
]);

it('refuses a state in a region the player and the resident have left', function () {
    [$user, , , $left, $resident, $session] = worldStateScenario();
    $region = Region::factory()->for($left->world)->create();
    $session->update(['region_id' => $region->id]);
    $state = $session->residentStates()->create(['world_resident_id' => $resident->id, 'region_id' => $region->id, 'position' => ['x' => 8, 'y' => 0, 'z' => 8], 'posture' => 'standing']);

    $this->actingAs($user)->putJson(route('worlds.sessions.residents.state.update', [$left->world_id, $session->id, $resident->id]), [
        'regionId' => $left->id,
        'position' => ['x' => 0, 'y' => 0, 'z' => 0],
    ])->assertJsonValidationErrors('regionId');

    expect($state->fresh()->position)->toBe(['x' => 8, 'y' => 0, 'z' => 8]);
});
