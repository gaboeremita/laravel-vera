<?php

use App\Models\Ai\AiModel;
use App\Models\Ai\AiProvider;
use App\Services\LlmProviders\LlmManager;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;

uses(LazilyRefreshDatabase::class);

beforeEach(fn () => Http::preventStrayRequests());

function llmClientModel(string $format, array $attributes = [], array $provider = []): AiModel
{
    return AiModel::factory()->for(AiProvider::factory()->state([
        'format' => $format,
        'url' => 'https://fake-llm.test/v1',
        'config_schema' => [
            ['name' => 'max_tokens', 'type' => 'integer'],
            ['name' => 'timeout', 'type' => 'integer'],
        ],
        ...$provider,
    ]), 'provider')->create(['endpoint' => 'model-1', ...$attributes]);
}

function llmClientReply(string $format): array
{
    return $format === 'anthropic'
        ? ['content' => [['type' => 'text', 'text' => 'Hello.']]]
        : ['choices' => [['message' => ['content' => 'Hello.']]]];
}

dataset('llm formats', ['generic', 'anthropic']);

it('sends the model\'s settings and waits as long as it is set to', function (string $format, string $url, array $header) {
    $timeout = null;
    Http::fake(function (Request $request, array $options) use (&$timeout, $format) {
        $timeout = $options['timeout'];

        return Http::response(llmClientReply($format));
    });
    $model = llmClientModel($format, ['config' => ['max_tokens' => 4000, 'timeout' => 45], 'additional_config' => ['top_k' => 5]]);

    $response = app(LlmManager::class)->forModel($model)->chat([['role' => 'user', 'content' => 'Hi']]);

    expect($response->content)->toBe('Hello.')->and($timeout)->toBe(45);
    Http::assertSent(fn (Request $request) => $request->url() === $url
        && $request->hasHeader(...$header)
        && collect($request->data())->sortKeys()->all() === [
            'max_tokens' => 4000,
            'messages' => [['role' => 'user', 'content' => 'Hi']],
            'model' => 'model-1',
            'stream' => false,
            'top_k' => 5,
        ]);
})->with([
    'generic' => ['generic', 'https://fake-llm.test/v1', ['Authorization', 'Bearer test-key']],
    'Anthropic' => ['anthropic', 'https://fake-llm.test/v1/messages', ['x-api-key', 'test-key']],
]);

it('sends no key when the provider has none', function (string $format) {
    Http::fake(['fake-llm.test/*' => Http::response(llmClientReply($format))]);

    app(LlmManager::class)->forModel(llmClientModel($format, provider: ['api_key' => null]))->chat([['role' => 'user', 'content' => 'Hi']]);

    Http::assertSent(fn (Request $request) => ! $request->hasHeader('Authorization') && ! $request->hasHeader('x-api-key'));
})->with('llm formats');

it('reports a failed chat request', function (string $format, Closure $response, string $message) {
    Http::fake(['fake-llm.test/*' => $response()]);
    $client = app(LlmManager::class)->forModel(llmClientModel($format));

    expect(fn () => $client->chat([['role' => 'user', 'content' => 'Hi']]))->toThrow(RuntimeException::class, $message);
})->with('llm formats')->with([
    'no connection' => [fn () => Http::failedConnection(), 'Failed to connect to LLM provider'],
    'error status' => [fn () => Http::response('overloaded', 529), 'overloaded'],
]);

it('sends every system message of a request to Anthropic', function (bool $cacheMarks, string|array $system) {
    Http::fake(['fake-llm.test/*' => Http::response(llmClientReply('anthropic'))]);

    app(LlmManager::class)->forModel(llmClientModel('anthropic', ['cache_marks' => $cacheMarks]))->chat([
        ['role' => 'system', 'content' => 'You are Mara.'],
        ['role' => 'user', 'content' => 'Hi'],
        ['role' => 'system', 'content' => [['type' => 'text', 'text' => 'Answer in one line.', 'cachePoint' => true]]],
    ]);

    Http::assertSent(fn (Request $request) => $request['system'] === $system && $request['messages'] === [['role' => 'user', 'content' => 'Hi']]);
})->with([
    'as one text' => [false, "You are Mara.\n\nAnswer in one line."],
    'as marked blocks' => [true, [
        ['type' => 'text', 'text' => 'You are Mara.'],
        ['type' => 'text', 'text' => 'Answer in one line.', 'cache_control' => ['type' => 'ephemeral']],
    ]],
]);

it('returns 502 with the reason when the LLM can\'t be reached during a chat', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant('assistant');
    Http::fake(['fake-llm.test/*' => Http::failedConnection()]);

    $response = $this->actingAs($user)->postJson(route('conversations.sendMessage', [$assistant, $conversation->id]), ['message' => ['content' => 'Hi']]);

    $response->assertStatus(502);
    expect($response->json('message'))->toContain('Failed to connect to LLM provider');
});
