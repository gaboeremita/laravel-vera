<?php

use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Http;

uses(LazilyRefreshDatabase::class);

it('keeps what every model call of a reply used, for when the conversation is opened again', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant();
    $usage = [['prompt_tokens' => 96, 'cost' => 0.0015], ['prompt_tokens' => 140, 'cost' => 0.0004]];
    Http::fake(['fake-llm.test/*' => Http::sequence()
        ->push([...toolCallResponse('call-1', 'basic_calculator', ['expression' => '6 * 7']), 'usage' => $usage[0]])
        ->push([...finalAnswerResponse('42.'), 'usage' => $usage[1]])]);
    $this->actingAs($user);

    $this->postJson(route('conversations.sendMessage', [$assistant, $conversation]), ['message' => ['content' => 'What is 6 times 7?']])
        ->assertOk()
        ->assertJsonPath('usage', $usage);

    $this->getJson(route('conversations.show', [$assistant, $conversation]))
        ->assertOk()
        ->assertJsonPath('messages.1.content', '42.')
        ->assertJsonPath('messages.1.usage', $usage);
});
