<?php

use App\Models\Ai\ImageGenModel;
use App\Models\Ai\ImageGenProvider;
use App\Services\ImageGenProviders\ImageGenManager;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;

uses(LazilyRefreshDatabase::class);

beforeEach(fn () => Http::preventStrayRequests());

function imageClientModel(string $format, array $attributes = []): ImageGenModel
{
    return ImageGenModel::factory()->for(ImageGenProvider::factory()->state(['format' => $format]), 'provider')->create($attributes);
}

it('sends the prompt with the model\'s extra settings and returns the image', function (string $format) {
    Http::fake(['fake-image.test/*' => Http::response(['data' => [['b64_json' => 'aW1hZ2U=']]])]);
    $model = imageClientModel($format, ['additional_config' => ['size' => '1024x1024']]);

    $result = app(ImageGenManager::class)->forModel($model)->generate('A red door');

    expect($result)->imageData->toBe('aW1hZ2U=')->contentType->toBe('image/png')->enhancedPrompt->toBe('A red door');
    Http::assertSent(fn (Request $request) => $request->url() === 'https://fake-image.test/api/v1/images'
        && $request->hasHeader('Authorization', 'Bearer test-key')
        && $request->data() === ['model' => 'test/image-model', 'prompt' => 'A red door', 'size' => '1024x1024']);
})->with(['openrouter', 'openai_compatible']);

it('uses the image type the service reports', function (string $format) {
    Http::fake(['fake-image.test/*' => Http::response(['data' => [['b64_json' => 'aW1hZ2U=', 'media_type' => 'image/webp']]])]);

    expect(app(ImageGenManager::class)->forModel(imageClientModel($format))->generate('A red door')->contentType)->toBe('image/webp');
})->with(['openrouter', 'openai_compatible']);

it('reports a failed image request', function (Closure $response, string $message) {
    Http::fake(['fake-image.test/*' => $response()]);
    $client = app(ImageGenManager::class)->forModel(imageClientModel('openrouter'));

    expect(fn () => $client->generate('A red door'))->toThrow(RuntimeException::class, $message);
})->with([
    'no connection' => [fn () => Http::failedConnection(), 'Failed to connect to image generation provider'],
    'error status' => [fn () => Http::response('out of credit', 402), 'Image generation request failed: out of credit'],
    'no image' => [fn () => Http::response(['data' => []]), 'did not contain an image'],
]);
