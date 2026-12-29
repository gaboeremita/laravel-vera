<?php

use App\Models\Ai\AiModel;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;

uses(LazilyRefreshDatabase::class);

it('lets an agent whose model has a context size open an old result, without its approval', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant();
    AiModel::query()->update(['context_size' => 200_000]);
    $conversation->messages()->create(['role' => 'tool_call', 'tool_calls' => [[
        'id' => 'call_0', 'name' => 'office__order', 'arguments' => [], 'error' => null,
        'result' => ['resultId' => 'k3x9ab', 'result' => 'Ordered 12 chairs.', 'mcpAction' => ['id' => '4', 'mcpServerId' => 1]],
    ]]]);
    fakeTurn(toolCallResponse('call_1', 'open_result', ['result_id' => 'k3x9ab']), finalAnswerResponse('Twelve.'));

    $this->actingAs($user)->postJson(route('conversations.sendMessage', [$assistant, $conversation]), ['message' => ['content' => 'How many chairs?']])
        ->assertOk()
        ->assertJsonPath('tool_calls.0.result', ['resultId' => 'k3x9ab', 'result' => 'Ordered 12 chairs.']);
});

it('offers no such tool when the model has no context size', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant();
    fakeTurn(finalAnswerResponse('Hi.'));

    $this->actingAs($user)->postJson(route('conversations.sendMessage', [$assistant, $conversation]), ['message' => ['content' => 'Hello']])->assertOk();

    expect(offeredToolNames())->not->toContain('open_result');
});
