<?php

namespace App\Http\Controllers\Api\Ai;

use App\Http\Controllers\Controller;
use App\Models\Ai\Provider;
use App\Models\User;
use App\Rules\ValidModelConfig;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * The models of the user's providers of one kind of AI service.
 */
abstract class ProviderModelController extends Controller
{
    abstract protected function providers(User $user): HasMany;

    /**
     * The rules of the fields a model has besides its name and endpoint.
     *
     * @return array<string, array<int, mixed>>
     */
    protected function typeRules(Provider $provider): array
    {
        return [
            'config' => ['nullable', 'array', new ValidModelConfig($provider->config_schema ?? [])],
            'additional_config' => ['nullable', 'array'],
            'prompt' => ['nullable', 'string'],
        ];
    }

    public function store(Request $request, int $provider): JsonResponse
    {
        $provider = $this->providers($request->user())->findOrFail($provider);
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'endpoint' => ['required', 'string', 'max:255'],
            ...$this->typeRules($provider),
        ]);

        return response()->json($provider->models()->create($validated), 201);
    }

    public function update(Request $request, int $provider, int $model): JsonResponse
    {
        $provider = $this->providers($request->user())->findOrFail($provider);
        $model = $provider->models()->findOrFail($model);
        $model->update($request->validate([
            'name' => ['sometimes', 'string', 'max:255'],
            'endpoint' => ['sometimes', 'string', 'max:255'],
            ...$this->typeRules($provider),
        ]));

        return response()->json($model);
    }

    public function destroy(Request $request, int $provider, int $model): JsonResponse
    {
        $this->providers($request->user())->findOrFail($provider)->models()->findOrFail($model)->delete();

        return response()->json(['message' => 'Model deleted']);
    }
}
