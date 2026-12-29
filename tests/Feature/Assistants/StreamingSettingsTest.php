<?php

use App\Enums\LiveText;
use App\Models\Assistants\AssistantUser;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

it('streams everything until the user chooses, and then only what they left on', function () {
    $assistantUser = AssistantUser::factory()->create();
    $assistant = ['assistant' => $assistantUser->assistant_id];
    $this->actingAs($assistantUser->user);

    $this->getJson(route('settings.show', $assistant))->assertOk()->assertJsonPath('streaming', ['thinking' => true, 'replies' => true]);
    expect($assistantUser->liveTexts())->toBe([LiveText::Thinking, LiveText::Reply]);

    // The settings page sends a form, where every value is a text.
    $this->post(route('settings.update', $assistant), ['_method' => 'PUT', 'streaming' => ['thinking' => '0', 'replies' => '1']], ['Accept' => 'application/json'])
        ->assertOk()
        ->assertJsonPath('streaming', ['thinking' => false, 'replies' => true]);

    $this->getJson(route('settings.show', $assistant))->assertOk()->assertJsonPath('streaming', ['thinking' => false, 'replies' => true]);
    expect($assistantUser->liveTexts())->toBe([LiveText::Reply]);
});
