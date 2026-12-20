<?php

use App\Contracts\SttProvider;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;

uses(RefreshDatabase::class);

beforeEach(function () {
    [$this->user, $this->assistant] = setUpAgentAssistant();
});

it('transcribes what a browser records', function (string $filename, string $mimeType) {
    $this->mock(SttProvider::class)->shouldReceive('transcribe')->once()->andReturn('Raise the price.');

    $this->actingAs($this->user)
        ->postJson(route('voice.transcribe', ['assistant' => $this->assistant->id]), ['audio' => UploadedFile::fake()->create($filename, 10, $mimeType)])
        ->assertSuccessful()
        ->assertExactJson(['text' => 'Raise the price.']);
})->with([
    'voice mode' => ['speech.wav', 'audio/x-wav'],
    'dictation in Chrome and Firefox' => ['speech.webm', 'video/webm'],
    'dictation in Safari' => ['speech.mp4', 'video/mp4'],
]);

it('refuses a file that is not a recording', function () {
    $this->mock(SttProvider::class)->shouldNotReceive('transcribe');

    $this->actingAs($this->user)
        ->postJson(route('voice.transcribe', ['assistant' => $this->assistant->id]), ['audio' => UploadedFile::fake()->create('notes.txt', 10, 'text/plain')])
        ->assertUnprocessable()
        ->assertJsonValidationErrors('audio');
});
