<?php

use App\Enums\Posture;
use App\Models\Assistants\Assistant;
use App\Models\Assistants\Pose;
use App\Models\Conversations\Conversation;
use App\Models\User;
use App\Models\World\Regions\Region;
use App\Models\World\Residents\WorldResident;
use App\Models\World\Sessions\WorldSession;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

/**
 * @return array{0: User, 1: Assistant, 2: Conversation, 3: Region, 4: WorldResident, 5: WorldSession}
 */
function postureScenario(): array
{
    $scenario = worldStateScenario();
    $scenario[1]->update(['portrait_type' => 'avatar3d']);
    Pose::factory()->create(['assistant_id' => $scenario[1]->id, 'name' => 'laugh']);
    Pose::factory()->create(['assistant_id' => $scenario[1]->id, 'name' => 'dance']);
    Pose::factory()->posture(Posture::Sitting)->create(['assistant_id' => $scenario[1]->id, 'name' => 'laugh']);

    return $scenario;
}

it('lists only the poses that fit her posture, since a pose keeps her posture', function () {
    $scenario = postureScenario();

    sendWorldMessage($this, $scenario, [], ['residentPosture' => 'sitting'])->assertSuccessful();

    expect(sentPrompt())
        ->toContain('You are sitting.')
        ->toContain('a pose keeps you sitting. Anything else you do goes in your narration.')
        ->toContain("Available poses:\nRegular: laugh\nRestricted: \n")
        ->not->toContain('dance');
});

it('assumes she is standing when no posture is sent', function () {
    $scenario = postureScenario();

    sendWorldMessage($this, $scenario, [])->assertSuccessful();

    expect(sentPrompt())
        ->toContain('You are standing.')
        ->toContain("Available poses:\nRegular: laugh, dance");
});

it('rejects an unknown posture', function () {
    $scenario = postureScenario();

    sendWorldMessage($this, $scenario, [], ['residentPosture' => 'floating'])->assertUnprocessable()->assertJsonValidationErrors(['residentPosture']);
});

it('lists only the poses that fit while she swims', function () {
    $scenario = postureScenario();
    Pose::factory()->posture(Posture::Swimming)->create(['assistant_id' => $scenario[1]->id, 'name' => 'splash']);

    sendWorldMessage($this, $scenario, [], ['residentPosture' => 'swimming'])->assertSuccessful();

    expect(sentPrompt())
        ->toContain('You are swimming.')
        ->toContain("Available poses:\nRegular: splash\nRestricted: \n");
});

it('lists restricted poses apart from the regular ones', function () {
    $scenario = postureScenario();
    Pose::factory()->restricted()->create(['assistant_id' => $scenario[1]->id, 'name' => 'tease']);
    Pose::factory()->posture(Posture::Sitting)->restricted()->create(['assistant_id' => $scenario[1]->id, 'name' => 'lean-in']);

    sendWorldMessage($this, $scenario, [], ['residentPosture' => 'sitting'])->assertSuccessful();

    expect(sentPrompt())
        ->toContain("Available poses:\nRegular: laugh\nRestricted: lean-in")
        ->not->toContain('tease');
});

it('leaves her idle default and the world\'s own motions out of the poses she picks from', function () {
    $scenario = postureScenario();
    foreach (['default', 'talk', 'walk', 'walk-start', 'greeting'] as $name) {
        Pose::factory()->create(['assistant_id' => $scenario[1]->id, 'name' => $name]);
    }

    sendWorldMessage($this, $scenario, [])->assertSuccessful();

    expect(sentPrompt())->toContain("Available poses:\nRegular: laugh, dance\n");
});
