<?php

use App\Models\Media\Image;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

uses(LazilyRefreshDatabase::class);

it('answers a message once, however often it is sent', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant();
    fakeTurn(finalAnswerResponse('Hi.'), finalAnswerResponse('Hi again.'));
    $this->actingAs($user);
    $send = fn (string $requestId) => $this->postJson(route('conversations.sendMessage', [$assistant, $conversation]), ['requestId' => $requestId, 'message' => ['content' => 'Hello']])->assertOk();
    $requestId = (string) Str::uuid();

    $first = $send($requestId);
    $repeated = $send($requestId);
    $another = $send((string) Str::uuid());

    expect($repeated->json())->toBe($first->json())
        ->and($another->json('content'))->toBe('Hi again.')
        ->and($conversation->messages()->oldest('id')->pluck('content')->all())->toBe(['Hello', 'Hi.', 'Hello', 'Hi again.']);
});

it('keeps one copy of a message that is answered on the second attempt', function () {
    Storage::fake('public');
    [$user, $assistant, $conversation] = setUpAgentAssistant();
    Http::fake(['fake-llm.test/*' => Http::sequence()->push(['error' => 'timeout'], 400)->push(finalAnswerResponse('A cat.'))]);
    $this->actingAs($user);
    $message = ['requestId' => (string) Str::uuid(), 'message' => ['content' => 'What is this?', 'images' => [base64_encode('fake-image-bytes')]]];

    $failed = $this->postJson(route('conversations.sendMessage', [$assistant, $conversation]), $message);
    $answered = $this->postJson(route('conversations.sendMessage', [$assistant, $conversation]), $message);

    expect($failed->isOk())->toBeFalse()
        ->and($answered->assertOk()->json('content'))->toBe('A cat.')
        ->and($conversation->messages()->oldest('id')->pluck('content')->all())->toBe(['What is this?', 'A cat.'])
        ->and(Image::count())->toBe(1)
        ->and(collect(Http::recorded()->last()[0]['messages'])->where('role', 'user'))->toHaveCount(1);
});
