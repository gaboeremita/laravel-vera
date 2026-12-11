<?php

use App\Models\Ai\VoiceModel;
use App\Models\Ai\VoiceProvider;
use App\Services\TtsProviders\TtsManager;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;

uses(LazilyRefreshDatabase::class);

beforeEach(fn () => Http::preventStrayRequests());

function voiceClientModel(string $format, string $url = 'https://fake-tts.test/speech', array $attributes = [], ?string $apiKey = 'test-key'): VoiceModel
{
    return VoiceModel::factory()
        ->for(VoiceProvider::factory()->state(['format' => $format, 'url' => $url, 'api_key' => $apiKey]), 'provider')
        ->create(['endpoint' => 'speech-1', 'voices' => ['tara'], ...$attributes]);
}

dataset('voice formats', ['openai_compatible', 'openai_tts', 'deepgram', 'elevenlabs']);

it('sends the text in the shape each service expects', function (string $format, string $url, array $header, array $body, string $contentType) {
    Http::fake(['fake-tts.test/*' => Http::response('audio-bytes')]);
    $client = app(TtsManager::class)->forModel(voiceClientModel($format));

    expect($client->synthesize('Good evening.', 'nova'))->toBe('audio-bytes')
        ->and($client->contentType())->toBe($contentType);
    Http::assertSent(fn (Request $request) => $request->url() === $url && $request->hasHeader(...$header) && $request->data() === $body);
})->with([
    'OpenAI-compatible' => ['openai_compatible', 'https://fake-tts.test/speech', ['Authorization', 'Bearer test-key'], ['model' => 'speech-1', 'input' => 'Good evening.', 'voice' => 'nova'], 'audio/wav'],
    'OpenAI' => ['openai_tts', 'https://fake-tts.test/speech', ['Authorization', 'Bearer test-key'], ['model' => 'speech-1', 'input' => 'Good evening.', 'voice' => 'nova'], 'audio/wav'],
    'Deepgram' => ['deepgram', 'https://fake-tts.test/speech/speech-1?model=nova', ['Authorization', 'Token test-key'], ['text' => 'Good evening.'], 'audio/mpeg'],
    'ElevenLabs' => ['elevenlabs', 'https://fake-tts.test/speech/nova', ['xi-api-key', 'test-key'], ['text' => 'Good evening.', 'model_id' => 'speech-1'], 'audio/mpeg'],
]);

it('speaks with the model\'s first voice when none is chosen', function (string $format) {
    Http::fake(['fake-tts.test/*' => Http::response('audio-bytes')]);

    app(TtsManager::class)->forModel(voiceClientModel($format))->synthesize('Good evening.');

    Http::assertSent(fn (Request $request) => str_contains($request->url().$request->body(), 'tara'));
})->with('voice formats');

it('sends no key when the provider has none', function (string $format) {
    Http::fake(['fake-tts.test/*' => Http::response('audio-bytes')]);

    app(TtsManager::class)->forModel(voiceClientModel($format, apiKey: null))->synthesize('Good evening.');

    Http::assertSent(fn (Request $request) => ! $request->hasHeader('Authorization') && ! $request->hasHeader('xi-api-key'));
})->with('voice formats');

it('waits as long as the model is set to, or the format\'s own default', function (string $format, array $config, int $timeout) {
    $used = null;
    Http::fake(function (Request $request, array $options) use (&$used) {
        $used = $options['timeout'];

        return Http::response('audio-bytes');
    });

    app(TtsManager::class)->forModel(voiceClientModel($format, attributes: ['config' => $config]))->synthesize('Good evening.');

    expect($used)->toBe($timeout);
})->with([
    'set on the model' => ['deepgram', ['timeout' => 45], 45],
    'self-hosted default' => ['openai_compatible', [], 120],
    'OpenAI default' => ['openai_tts', [], 30],
    'Deepgram default' => ['deepgram', [], 30],
    'ElevenLabs default' => ['elevenlabs', [], 30],
]);

it('sends the speaking instructions only to OpenAI', function (string $format, bool $sent) {
    Http::fake(['fake-tts.test/*' => Http::response('audio-bytes')]);

    app(TtsManager::class)->forModel(voiceClientModel($format))->synthesize('Good evening.', options: ['instructions' => 'Whisper.']);

    Http::assertSent(fn (Request $request) => str_contains($request->body(), 'Whisper.') === $sent);
})->with([['openai_tts', true], ['openai_compatible', false], ['deepgram', false], ['elevenlabs', false]]);

it('reports a failed voice request', function (string $format, Closure $response, string $message) {
    Http::fake(['fake-tts.test/*' => $response()]);
    $client = app(TtsManager::class)->forModel(voiceClientModel($format));

    expect(fn () => $client->synthesize('Good evening.'))->toThrow(RuntimeException::class, $message);
})->with('voice formats')->with([
    'no connection' => [fn () => Http::failedConnection(), 'Failed to connect to TTS provider'],
    'error status' => [fn () => Http::response('unknown voice', 422), 'TTS synthesis request failed: unknown voice'],
]);
