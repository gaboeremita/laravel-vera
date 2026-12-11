<?php

use App\Services\LlmProviders\LlmManager;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;

function configureFallbackLlm(array $settings = [], string $format = 'generic'): void
{
    config()->set('ai.default', [
        ...config('ai.default'),
        'url' => 'https://fallback.test/v1',
        'key' => 'fallback-key',
        'model' => 'fallback-model',
        'format' => $format,
        'config' => [...config('ai.default.config'), ...$settings],
    ]);
    Http::preventStrayRequests();
    Http::fake(['fallback.test/*' => Http::response($format === 'anthropic'
        ? ['content' => [['type' => 'text', 'text' => 'Hello.']]]
        : ['choices' => [['message' => ['content' => 'Hello.', 'reasoning' => 'They greeted me.']]]])]);
}

it('sends the configured reply limit', function (string $format) {
    configureFallbackLlm(['max_tokens' => 2048], $format);

    app(LlmManager::class)->forModel(null)->chat([['role' => 'user', 'content' => 'Hi']]);

    Http::assertSent(fn (Request $request) => $request['model'] === 'fallback-model' && $request['max_tokens'] === 2048);
})->with(['generic', 'anthropic']);

it('sends no reply limit when none is configured', function () {
    configureFallbackLlm(['max_tokens' => 0]);

    app(LlmManager::class)->forModel(null)->chat([['role' => 'user', 'content' => 'Hi']]);

    Http::assertSent(fn (Request $request) => ! array_key_exists('max_tokens', $request->data()));
});

it('reads the model\'s reasoning from the configured field', function () {
    configureFallbackLlm(['thinking_key' => 'reasoning']);

    $response = app(LlmManager::class)->forModel(null)->chat([['role' => 'user', 'content' => 'Hi']]);

    expect($response)->content->toBe('Hello.')->thinking->toBe('They greeted me.');
});
