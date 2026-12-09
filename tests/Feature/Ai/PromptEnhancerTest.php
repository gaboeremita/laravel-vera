<?php

use App\Models\Ai\ImageGenModel;
use App\Models\Ai\ImageGenProvider;
use App\Models\Ai\VideoGenModel;
use App\Models\Ai\VideoGenProvider;
use App\Services\AvatarBackground\AvatarBackgroundPromptEnhancer;
use App\Services\ImageGenProviders\ImageGenPromptEnhancer;
use App\Services\VideoGenProviders\VideoGenPromptEnhancer;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

uses(LazilyRefreshDatabase::class);

dataset('enhancers', [
    'image' => [ImageGenPromptEnhancer::class, 'prompt for an image generation model'],
    'video' => [VideoGenPromptEnhancer::class, 'prompt for a video generation model'],
    'avatar background' => [AvatarBackgroundPromptEnhancer::class, 'two separate, detailed, concrete image-generation prompts'],
]);

it('sends the persona first and ends on the task with the request', function (string $enhancer, string $task) {
    [, , $conversation] = setUpAgentAssistant('assistant', ['prompt' => [
        'identity' => ['You are a lighthouse keeper.'],
        'style rules' => ['Format answers with markdown headings.'],
    ]]);
    $conversation->update(['long_term_memory' => 'They repaired the lamp together.']);
    $conversation->messages()->create(['role' => 'assistant', 'content' => 'The storm is close.']);
    fakeTurn(finalAnswerResponse('a lighthouse'));

    app($enhancer)->enhance('the lamp room', $conversation->assistantUser(), $conversation);

    $messages = Http::recorded()[0][0]['messages'];
    expect(array_column($messages, 'role'))->toBe(['system', 'assistant', 'user'])
        ->and($messages[0]['content'])->toContain('You are a lighthouse keeper.')->toContain('They repaired the lamp together.')->not->toContain('markdown headings')
        ->and($messages[2]['content'])->toContain($task)->toEndWith('Request: the lamp room');
})->with('enhancers');

it('leaves expression tags and idle actions out of the history and keeps the last 20 messages', function (string $enhancer) {
    [, , $conversation] = setUpAgentAssistant('assistant');
    foreach (range(1, 21) as $number) {
        $conversation->messages()->create(['role' => 'user', 'content' => "Message {$number}"]);
    }
    $conversation->messages()->create(['role' => 'assistant', 'content' => '[emotion: happy] The sea is calm.']);
    $conversation->messages()->create(['role' => 'assistant', 'content' => '*dusts the shelf*', 'source' => 'idle']);
    fakeTurn(finalAnswerResponse('a calm sea'));

    app($enhancer)->enhance('the sea', $conversation->assistantUser(), $conversation);

    $history = array_column(array_slice(Http::recorded()[0][0]['messages'], 1, -1), 'content');
    expect($history)->toHaveCount(20)
        ->and($history[0])->toBe('Message 3')
        ->and(trim($history[19]))->toBe('The sea is calm.');
})->with('enhancers');

it('sends what the user wrote for the provider and for the model', function (string $enhancer, string $provider, string $model) {
    [, , $conversation] = setUpAgentAssistant('assistant');
    $selected = $model::factory()->for($provider::factory()->state(['prompt' => 'Keep the horizon level.']), 'provider')->create(['prompt' => 'Use natural light.']);
    fakeTurn(finalAnswerResponse('a harbour'));

    app($enhancer)->enhance('the harbour', $conversation->assistantUser(), $conversation, $selected);

    expect(Http::recorded()[0][0]['messages'][0]['content'])->toContain("Keep the horizon level.\n\nUse natural light.");
})->with([
    'image' => [ImageGenPromptEnhancer::class, ImageGenProvider::class, ImageGenModel::class],
    'video' => [VideoGenPromptEnhancer::class, VideoGenProvider::class, VideoGenModel::class],
]);

it('uses the request as written and logs a warning when the reply is unusable', function (string $enhancer, string $reply, string|array $expected) {
    [, , $conversation] = setUpAgentAssistant('assistant');
    fakeTurn(finalAnswerResponse($reply));
    Log::spy();

    expect(app($enhancer)->enhance('the pier', $conversation->assistantUser(), $conversation))->toBe($expected);
    Log::shouldHaveReceived('warning')->once();
})->with([
    'empty image reply' => [ImageGenPromptEnhancer::class, ' ', 'the pier'],
    'empty video reply' => [VideoGenPromptEnhancer::class, '', ['description' => 'the pier', 'duration' => null, 'aspectRatio' => null, 'generateAudio' => null]],
    'background reply without sections' => [AvatarBackgroundPromptEnhancer::class, 'wet planks under a grey sky', ['floor' => 'the pier', 'surroundings' => 'the pier']],
]);
