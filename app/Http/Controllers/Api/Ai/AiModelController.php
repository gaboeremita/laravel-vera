<?php

namespace App\Http\Controllers\Api\Ai;

use App\Models\Ai\Provider;
use App\Models\User;
use Illuminate\Database\Eloquent\Relations\HasMany;

class AiModelController extends ProviderModelController
{
    protected function providers(User $user): HasMany
    {
        return $user->aiProviders();
    }

    protected function typeRules(Provider $provider): array
    {
        return [
            ...parent::typeRules($provider),
            'thinking_key' => ['nullable', 'string', 'max:100'],
            'supports_tools' => ['sometimes', 'boolean'],
            'cache_marks' => ['sometimes', 'boolean'],
            'context_size' => ['nullable', 'integer', 'min:1000', 'max:2147483647'],
            'conversation_key_field' => ['nullable', 'string', 'max:64', 'regex:/^[A-Za-z_][A-Za-z0-9_]*$/'],
        ];
    }
}
