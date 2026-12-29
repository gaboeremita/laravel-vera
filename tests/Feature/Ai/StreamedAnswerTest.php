<?php

use App\Contracts\HearsAnswer;
use App\DTOs\LlmResponse;
use App\Exceptions\ProviderFailed;
use App\Models\Ai\AiModel;
use App\Models\Ai\AiProvider;
use App\Services\LlmProviders\LlmManager;
use App\Services\LlmProviders\StreamedAnswer;
use GuzzleHttp\Psr7\PumpStream;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Http\Client\Factory;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;

uses(LazilyRefreshDatabase::class);

beforeEach(fn () => Http::preventStrayRequests());

/** Writes down what it hears, in order. */
class NotesAnswer implements HearsAnswer
{
    /** @var list<string> */
    public array $heard = [];

    public function answerStarts(): void
    {
        $this->heard[] = 'starts';
    }

    public function hearThinking(string $text): void
    {
        $this->heard[] = "thinking: {$text}";
    }

    public function hearReply(string $text): void
    {
        $this->heard[] = "reply: {$text}";
    }

    public function answerEnds(): void
    {
        $this->heard[] = 'ends';
    }
}

/**
 * @param  list<array<string, mixed>>  $events
 */
function eventStream(array $events, string $end = "data: [DONE]\n\n"): string
{
    return ": OPENROUTER PROCESSING\n\n".implode('', array_map(fn (array $event): string => 'data: '.json_encode($event)."\n\n", $events)).$end;
}

/**
 * @param  array<string, mixed>|string  $answer
 */
function answerFrom(string $format, array|string $answer, ?HearsAnswer $listener = null): LlmResponse
{
    Http::fake(['fake-llm.test/*' => is_string($answer) ? Http::response($answer, headers: ['Content-Type' => 'text/event-stream; charset=utf-8']) : Http::response($answer)]);
    $model = AiModel::factory()->for(AiProvider::factory()->state(['format' => $format, 'url' => 'https://fake-llm.test/v1']), 'provider')->create(['thinking_key' => 'reasoning']);
    $client = app(LlmManager::class)->forModel($model);

    return ($listener === null ? $client : $client->streamingTo($listener))->chat([['role' => 'user', 'content' => 'Weather in Lima and Quito?']]);
}

function genericDelta(array $delta, ?string $finishReason = null): array
{
    return ['choices' => [['index' => 0, 'delta' => $delta, 'finish_reason' => $finishReason]]];
}

dataset('answers', [
    'generic' => [
        'generic',
        [
            'choices' => [['message' => [
                'content' => 'I will check. ☀',
                'reasoning' => 'Two cities.',
                'tool_calls' => [
                    ['id' => 'a', 'function' => ['name' => 'get_weather', 'arguments' => '{"city":"Lima"}']],
                    ['id' => 'b', 'function' => ['name' => 'get_weather', 'arguments' => '{"city":"Quito"}']],
                ],
            ]]],
            'usage' => ['prompt_tokens' => 96, 'completion_tokens' => 167],
        ],
        fn () => [
            genericDelta(['content' => '', 'reasoning' => 'Two ']),
            genericDelta(['content' => '', 'reasoning' => 'cities.']),
            genericDelta(['content' => 'I will ', 'reasoning' => null]),
            genericDelta(['content' => 'check. ☀']),
            genericDelta(['content' => null, 'tool_calls' => [['index' => 0, 'id' => 'a', 'type' => 'function', 'function' => ['name' => 'get_weather', 'arguments' => '']]]]),
            genericDelta(['tool_calls' => [['index' => 0, 'function' => ['arguments' => '{"city":']]]]),
            genericDelta(['tool_calls' => [['index' => 0, 'function' => ['arguments' => '"Lima"}']]]]),
            genericDelta(['tool_calls' => [['index' => 1, 'id' => 'b', 'type' => 'function', 'function' => ['name' => 'get_weather', 'arguments' => '{"city":"Quito"}']]]]),
            genericDelta(['content' => ''], 'tool_calls'),
            ['choices' => [], 'usage' => ['prompt_tokens' => 96, 'completion_tokens' => 167]],
        ],
    ],
    'Anthropic' => [
        'anthropic',
        [
            'content' => [
                ['type' => 'thinking', 'thinking' => 'Two cities.', 'signature' => 'x'],
                ['type' => 'text', 'text' => 'I will check. ☀'],
                ['type' => 'tool_use', 'id' => 'a', 'name' => 'get_weather', 'input' => ['city' => 'Lima']],
                ['type' => 'tool_use', 'id' => 'b', 'name' => 'list_cities', 'input' => []],
            ],
            'usage' => ['input_tokens' => 96, 'output_tokens' => 167],
        ],
        fn () => [
            ['type' => 'message_start', 'message' => ['content' => [], 'usage' => ['input_tokens' => 96, 'output_tokens' => 1]]],
            ['type' => 'content_block_start', 'index' => 0, 'content_block' => ['type' => 'thinking', 'thinking' => '', 'signature' => '']],
            ['type' => 'ping'],
            ['type' => 'content_block_delta', 'index' => 0, 'delta' => ['type' => 'thinking_delta', 'thinking' => 'Two ']],
            ['type' => 'content_block_delta', 'index' => 0, 'delta' => ['type' => 'thinking_delta', 'thinking' => 'cities.']],
            ['type' => 'content_block_delta', 'index' => 0, 'delta' => ['type' => 'signature_delta', 'signature' => 'x']],
            ['type' => 'content_block_stop', 'index' => 0],
            ['type' => 'content_block_start', 'index' => 1, 'content_block' => ['type' => 'text', 'text' => '']],
            ['type' => 'content_block_delta', 'index' => 1, 'delta' => ['type' => 'text_delta', 'text' => 'I will ']],
            ['type' => 'content_block_delta', 'index' => 1, 'delta' => ['type' => 'text_delta', 'text' => 'check. ☀']],
            ['type' => 'content_block_start', 'index' => 2, 'content_block' => ['type' => 'tool_use', 'id' => 'a', 'name' => 'get_weather', 'input' => []]],
            ['type' => 'content_block_delta', 'index' => 2, 'delta' => ['type' => 'input_json_delta', 'partial_json' => '{"city":']],
            ['type' => 'content_block_delta', 'index' => 2, 'delta' => ['type' => 'input_json_delta', 'partial_json' => '"Lima"}']],
            ['type' => 'content_block_start', 'index' => 3, 'content_block' => ['type' => 'tool_use', 'id' => 'b', 'name' => 'list_cities', 'input' => []]],
            ['type' => 'content_block_delta', 'index' => 3, 'delta' => ['type' => 'input_json_delta', 'partial_json' => '']],
            ['type' => 'message_delta', 'delta' => ['stop_reason' => 'tool_use'], 'usage' => ['output_tokens' => 167]],
            ['type' => 'message_stop'],
        ],
    ],
]);

it('gives the same answer streamed as whole, and tells what is new as it arrives', function (string $format, array $whole, array $events) {
    $listener = new NotesAnswer;

    $streamed = answerFrom($format, eventStream($events), $listener);

    Http::assertSent(fn (Request $request): bool => $request['stream'] === true);
    Http::swap(new Factory);
    expect($streamed)->toEqual(answerFrom($format, $whole))
        ->and($streamed->thinking)->toBe('Two cities.')
        ->and($streamed->toolCalls)->toHaveCount(2)
        ->and($listener->heard)->toBe(['starts', 'thinking: Two ', 'thinking: cities.', 'reply: I will ', 'reply: check. ☀', 'ends']);
})->with('answers');

it('takes a whole answer from a provider that does not stream', function (string $format, array $whole, array $events) {
    expect(answerFrom($format, $whole, new NotesAnswer)->content)->toBe('I will check. ☀');
})->with('answers');

it('fails when a streamed answer ends badly', function (string $format, array $events, string $message) {
    expect(fn () => answerFrom($format, eventStream($events, ''), new NotesAnswer))->toThrow(ProviderFailed::class, $message);
})->with([
    'generic, cut off' => ['generic', fn () => [genericDelta(['content' => 'I will'])], 'closed before the answer was complete'],
    'generic, with an error' => ['generic', fn () => [genericDelta(['content' => 'I will']), ['error' => ['message' => 'Overloaded'], ...genericDelta(['content' => ''], 'error')]], 'Overloaded'],
    'Anthropic, cut off' => ['anthropic', fn () => [['type' => 'message_start', 'message' => []]], 'closed before the answer was complete'],
    'Anthropic, with an error' => ['anthropic', fn () => [['type' => 'error', 'error' => ['type' => 'overloaded_error', 'message' => 'Overloaded']]], 'Overloaded'],
]);

it('stops an answer that takes longer than the model is given', function () {
    $listener = new class extends NotesAnswer
    {
        public function hearReply(string $text): void
        {
            test()->travel(1)->hours();
        }
    };

    expect(fn () => answerFrom('generic', eventStream([genericDelta(['content' => 'One']), genericDelta(['content' => ' two'])]), $listener))->toThrow(ProviderFailed::class, 'took too long');
});

it('gives each part of an answer before the next one arrives', function () {
    $arrived = 0;
    $body = new PumpStream(function () use (&$arrived): string|false {
        return $arrived < 3 ? 'data: {"part":'.++$arrived."}\n\n" : false;
    });

    $seen = [];
    foreach ((new StreamedAnswer($body, now()->addMinute()))->events() as $event) {
        $seen[] = [$event['part'], $arrived];
    }

    expect($seen)->toBe([[1, 1], [2, 2], [3, 3]]);
});
