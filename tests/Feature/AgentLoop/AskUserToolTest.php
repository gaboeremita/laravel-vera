<?php

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;

uses(RefreshDatabase::class);

beforeEach(function () {
    [$this->user, $this->assistant, $this->conversation] = setUpAgentAssistant();
    $this->send = fn (string $content) => $this->actingAs($this->user)->postJson(
        route('conversations.sendMessage', ['assistant' => $this->assistant->id, 'conversation' => $this->conversation->id]),
        ['message' => ['content' => $content]],
    );
});

it('ends the turn with the questions and keeps them for the next one', function () {
    $options = [['label' => 'Toon', 'description' => 'Playful proportions.'], ['label' => 'Realistic']];
    Http::fake(['fake-llm.test/*' => Http::sequence()
        ->push(toolCallResponse('call_1', 'ask_user', ['message' => 'A cat it is.', 'questions' => [['decision' => 'style', 'question' => 'Which art style?', 'answer_type' => 'text', 'options' => $options]]]))
        ->push(finalAnswerResponse('Toon, then.'))]);

    $response = ($this->send)('I need a cat model');

    $response->assertSuccessful()
        ->assertJsonPath('content', "A cat it is.\n\nWhich art style?")
        ->assertJsonPath('tool_calls.0.result.questions', [[
            'question' => 'Which art style?',
            'answerType' => 'text',
            'unit' => null,
            'options' => [$options[0], ['label' => 'Realistic', 'description' => null]],
            'multiple' => false,
        ]]);
    Http::assertSentCount(1);

    ($this->send)('Toon, but with big ears');

    [$toolCall, $reply] = collect(Http::recorded()[1][0]['messages'])->where('role', 'assistant')->values();
    expect($toolCall['tool_calls'][0]['function']['name'])->toBe('ask_user')
        ->and($reply['content'])->toBe("A cat it is.\n\nWhich art style?");
});

it('gives a question without its decision, or with an unknown answer type, back to the model to correct', function () {
    Http::fake(['fake-llm.test/*' => Http::sequence()
        ->push(toolCallResponse('call_1', 'ask_user', ['message' => 'A cat it is.', 'questions' => [['question' => 'Which art style?', 'answer_type' => 'color']]]))
        ->push(finalAnswerResponse('Any style in mind?'))]);

    ($this->send)('I need a cat model')->assertSuccessful()->assertJsonPath('content', 'Any style in mind?');

    expect(toolResultSentBack())->toContain('decision')->toContain('answer_type');
});

it('leaves out text written next to the questions, whose message takes its place', function () {
    $toolStep = toolCallResponse('call_1', 'ask_user', ['message' => 'A cat it is.', 'questions' => [['decision' => 'style', 'question' => 'Which art style?', 'answer_type' => 'text', 'options' => [['label' => 'Toon'], ['label' => 'Realistic']]]]]);
    $toolStep['choices'][0]['message']['content'] = 'A cat, then. Which art style would you like?';
    Http::fake(['fake-llm.test/*' => Http::response($toolStep)]);

    ($this->send)('I need a cat model')->assertSuccessful()->assertJsonPath('content', "A cat it is.\n\nWhich art style?");
});

it('needs an option only for a next step, which shows them as buttons', function (bool $nextStep, string $reply) {
    Http::fake(['fake-llm.test/*' => Http::sequence()
        ->push(toolCallResponse('call_1', 'ask_user', ['message' => 'A cat it is.', 'next_step' => $nextStep, 'questions' => [['decision' => 'name', 'question' => 'What is it called?', 'answer_type' => 'text']]]))
        ->push(finalAnswerResponse('Asked again.'))]);

    ($this->send)('I need a cat model')->assertSuccessful()->assertJsonPath('content', $reply);
})->with([
    'a question before a task' => [false, "A cat it is.\n\nWhat is it called?"],
    'a next step' => [true, 'Asked again.'],
]);

it('gives a question back when it names no answer type, or offers a date option without a date', function (array $question, string $problem) {
    Http::fake(['fake-llm.test/*' => Http::sequence()
        ->push(toolCallResponse('call_1', 'ask_user', ['message' => 'A coupon it is.', 'questions' => [['decision' => 'period', 'question' => 'When should it run?', ...$question]]]))
        ->push(finalAnswerResponse('Asked again.'))]);

    ($this->send)('I need a coupon')->assertSuccessful()->assertJsonPath('content', 'Asked again.');

    expect(toolResultSentBack())->toContain($problem);
})->with([
    'no answer type' => [['options' => [['label' => 'January 2027'], ['label' => 'March 2027']]], 'answer_type'],
    'an option without a date' => [['answer_type' => 'date_range', 'options' => [['label' => '1 to 31 January 2027'], ['label' => 'Other dates']]], 'Replace: Other dates.'],
]);
