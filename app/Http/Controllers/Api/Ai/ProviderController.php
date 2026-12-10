<?php

namespace App\Http\Controllers\Api\Ai;

use App\Http\Controllers\Controller;
use App\Models\User;
use BackedEnum;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * The user's providers of one kind of AI service.
 */
abstract class ProviderController extends Controller
{
    abstract protected function providers(User $user): HasMany;

    /**
     * @return class-string<BackedEnum>
     */
    abstract protected function formatEnum(): string;

    /**
     * The rules of the fields a provider has besides its name, address, key and format.
     *
     * @return array<string, array<int, mixed>>
     */
    protected function typeRules(): array
    {
        return [
            'prompt' => ['nullable', 'string'],
            'config_schema' => ['nullable', 'array'],
        ];
    }

    public function index(Request $request): JsonResponse
    {
        return response()->json($this->providers($request->user())->with(['models' => fn ($query) => $query->orderBy('id')])->orderBy('id')->get());
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'url' => ['required', 'string', 'url', 'max:255'],
            'api_key' => ['nullable', 'string'],
            'format' => ['required', Rule::enum($this->formatEnum())],
            ...$this->typeRules(),
        ]);

        return response()->json($this->providers($request->user())->create($validated), 201);
    }

    public function update(Request $request, int $provider): JsonResponse
    {
        $provider = $this->providers($request->user())->findOrFail($provider);
        $provider->update($request->validate([
            'name' => ['sometimes', 'string', 'max:255'],
            'url' => ['sometimes', 'string', 'url', 'max:255'],
            'api_key' => ['sometimes', 'string'],
            'format' => ['sometimes', Rule::enum($this->formatEnum())],
            ...$this->typeRules(),
        ]));

        return response()->json($provider);
    }

    public function destroy(Request $request, int $provider): JsonResponse
    {
        $this->providers($request->user())->findOrFail($provider)->delete();

        return response()->json(['message' => 'Provider deleted']);
    }
}
