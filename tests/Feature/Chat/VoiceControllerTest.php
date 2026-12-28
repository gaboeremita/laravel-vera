<?php

use App\Actions\Voice\SynthesizeSpeech;
use App\Contracts\SttProvider;
use App\Contracts\TtsProvider;
use App\Models\Assistants\AssistantUser;
use App\Services\TtsProviders\TtsManager;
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

it('leaves the citations out of what it says, before a chat reply is cut to its start', function () {
    $tts = Mockery::mock(TtsProvider::class, ['contentType' => 'audio/mpeg']);
    $this->mock(TtsManager::class, fn ($manager) => $manager->shouldReceive(['selectedModel' => null, 'selectedVoice' => null, 'forModel' => $tts]));
    $start = str_repeat('a', 190);
    $tts->shouldReceive('synthesize')->once()->withSomeOfArgs('Sales fell.')->andReturn('audio');
    $tts->shouldReceive('synthesize')->once()->withSomeOfArgs("{$start} and so on")->andReturn('audio');

    $this->actingAs($this->user)
        ->postJson(route('voice.synthesize', ['assistant' => $this->assistant->id]), ['text' => "Sales fell.[^abc123]\n[^abc123]: The sales table."])
        ->assertSuccessful();
    app(SynthesizeSpeech::class)->reply(AssistantUser::sole(), "{$start}[^abc123] and so on, until the end.\n\n[^abc123]: The sales table.");
});
