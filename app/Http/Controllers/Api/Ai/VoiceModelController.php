<?php

namespace App\Http\Controllers\Api\Ai;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class VoiceModelController extends Controller
{
    public function store(Request $request, int $providerId): JsonResponse
    {
        $provider = $request->user()->voiceProviders()->findOrFail($providerId);

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'endpoint' => ['required', 'string', 'max:255'],
            'voices' => ['sometimes', 'array'],
            'voices.*' => ['string'],
            'config' => ['sometimes', 'array'],
        ]);

        $validated['voices'] ??= [];
        $validated['config'] ??= [];

        $model = $provider->models()->create($validated);

        return response()->json($model, 201);
    }

    public function update(Request $request, int $providerId, int $id): JsonResponse
    {
        $model = $request->user()->voiceProviders()->findOrFail($providerId)
            ->models()
            ->findOrFail($id);

        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'max:255'],
            'endpoint' => ['sometimes', 'string', 'max:255'],
            'voices' => ['nullable', 'array'],
            'voices.*' => ['string'],
            'config' => ['nullable', 'array'],
        ]);

        $model->update($validated);

        return response()->json($model);
    }

    public function destroy(Request $request, int $providerId, int $id): JsonResponse
    {
        $request->user()->voiceProviders()->findOrFail($providerId)
            ->models()
            ->findOrFail($id)
            ->delete();

        return response()->json(['message' => 'Model deleted']);
    }

    /**
     * Voice models otherwise share the provider's seeded, read-only catalog nature — this only
     * updates the prompt injected into voice-mode conversations, not the model's config.
     */
    public function updatePrompt(Request $request, int $providerId, int $id): JsonResponse
    {
        $validated = $request->validate([
            'prompt' => ['nullable', 'array'],
        ]);

        $model = $request->user()->voiceProviders()->findOrFail($providerId)
            ->models()
            ->findOrFail($id);

        $model->update($validated);

        return response()->json($model);
    }
}
