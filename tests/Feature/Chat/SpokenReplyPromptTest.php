<?php

use App\Contracts\SttProvider;
use App\Models\Ai\VoiceModel;
use App\Models\Ai\VoiceProvider;
use App\Models\Assistants\Assistant;
use App\Models\Conversations\Conversation;
use App\Models\Settings;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Testing\TestResponse;

uses(RefreshDatabase::class);

/**
 * An assistant whose prompt has sections for written and spoken replies, with
 * a voice model whose provider and model add prompts of their own.
 *
 * @return array{0: User, 1: Assistant, 2: Conversation}
 */
function spokenReplyAssistant(): array
{
    [$user, $assistant, $conversation] = setUpAgentAssistant('assistant', ['prompt' => [
        'identity' => ['You are a night-shift radio host.'],
        'style rules' => ['Format answers with markdown headings.'],
        'OOC mode' => ['Step out of character when asked out of character.'],
        'image handling' => ['Describe the images you are sent.'],
        'voice mode' => ['Keep replies easy to say aloud.'],
    ]]);

    $voiceProvider = VoiceProvider::factory()->for($user)->create([
        'url' => 'https://fake-tts.test/speech',
        'format' => 'openai_tts',
        'prompt' => ['instructions' => 'Write numbers as words for the speech engine.'],
    ]);
    $voiceModel = VoiceModel::factory()->for($voiceProvider, 'provider')->create([
        'prompt' => ['delivery' => 'Your voice is low and unhurried.'],
    ]);

    $settings = Settings::where('user_id', $user->id)->where('assistant_id', $assistant->id)->first();
    $settings->update(['data' => [...$settings->data, 'tts_model_id' => $voiceModel->id, 'tts_voice' => 'nova', 'discordVoiceResponseMode' => 'both']]);

    Http::fake([
        'fake-llm.test/*' => Http::response(finalAnswerResponse('[emotion: happy] Good evening, night owls.')),
        'fake-tts.test/*' => Http::response('spoken-bytes', 200, ['Content-Type' => 'audio/mpeg']),
    ]);

    return [$user, $assistant, $conversation];
}

/**
 * Sends one user message by the given route to a spoken reply.
 */
function sendForSpokenReply(string $trigger, $test, User $user, Assistant $assistant, $conversation): TestResponse
{
    if ($trigger === 'discord') {
        $stt = Mockery::mock(SttProvider::class);
        $stt->shouldReceive('transcribe')->andReturn('Who is calling in?');
        app()->instance(SttProvider::class, $stt);

        return $test->actingAs($user)->postJson(route('conversations.sendDiscordMessage', $assistant), ['channel_id' => 'radio-booth', 'audio' => base64_encode('voice-note'), 'audioContentType' => 'audio/ogg']);
    }

    $payload = $trigger === 'live voice'
        ? ['message' => ['content' => 'Who is calling in?'], 'voice_mode' => true]
        : ['message' => ['content' => '/send-voice-message Who is calling in?']];

    return $test->actingAs($user)->postJson(route('conversations.sendMessage', [$assistant, $conversation->id]), $payload);
}

it('gives every spoken reply the voice provider and model prompts and leaves out the sections for written replies', function (string $trigger) {
    [$user, $assistant, $conversation] = spokenReplyAssistant();

    sendForSpokenReply($trigger, $this, $user, $assistant, $conversation)->assertSuccessful();

    expect(promptOfRequest(0))
        ->toContain('Write numbers as words for the speech engine.')
        ->toContain('Your voice is low and unhurried.')
        ->not->toContain('Format answers with markdown headings.')
        ->not->toContain('Step out of character when asked out of character.')
        ->not->toContain('Describe the images you are sent.')
        ->not->toContain('Keep replies easy to say aloud.');
})->with(['live voice', 'voice message command', 'discord']);

it('leaves the voice sections out of a written reply', function () {
    [$user, $assistant, $conversation] = spokenReplyAssistant();

    $this->actingAs($user)->postJson(route('conversations.sendMessage', [$assistant, $conversation->id]), ['message' => ['content' => 'Who is calling in?']])->assertSuccessful();

    expect(promptOfRequest(0))
        ->toContain('Format answers with markdown headings.')
        ->not->toContain('Keep replies easy to say aloud.')
        ->not->toContain('Write numbers as words for the speech engine.');
});

it('says a voice message with the speaking instructions read from the reply', function () {
    [$user, $assistant, $conversation] = spokenReplyAssistant();

    $response = $this->actingAs($user)->postJson(route('conversations.sendMessage', [$assistant, $conversation->id]), ['message' => ['content' => '/send-voice-message Who is calling in?']]);

    $response->assertSuccessful();
    expect($response->json('tts_instructions'))->toContain('Emotion: happy')
        ->and($response->json('audioBase64'))->toBe(base64_encode('spoken-bytes'));
    Http::assertSent(fn (Request $request) => str_contains($request->url(), 'fake-tts.test')
        && str_contains($request['instructions'] ?? '', 'Emotion: happy')
        && $request['input'] === 'Good evening, night owls.');
});

it('leaves a live voice reply for the client to say', function () {
    [$user, $assistant, $conversation] = spokenReplyAssistant();

    $response = $this->actingAs($user)->postJson(route('conversations.sendMessage', [$assistant, $conversation->id]), ['message' => ['content' => 'Who is calling in?'], 'voice_mode' => true]);

    $response->assertSuccessful();
    expect($response->json('tts_instructions'))->toContain('Emotion: happy')
        ->and($response->json())->not->toHaveKey('audioBase64');
    Http::assertNotSent(fn (Request $request) => str_contains($request->url(), 'fake-tts.test'));
});
