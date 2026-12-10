<?php

namespace App\Http\Controllers\Api\Ai;

use App\Models\Ai\Provider;
use App\Models\User;
use App\Rules\ValidPromptStructure;
use Illuminate\Database\Eloquent\Relations\HasMany;

class VoiceModelController extends ProviderModelController
{
    protected function providers(User $user): HasMany
    {
        return $user->voiceProviders();
    }

    protected function typeRules(Provider $provider): array
    {
        return [
            'voices' => ['sometimes', 'array'],
            'voices.*' => ['string'],
            'config' => ['sometimes', 'array'],
            'prompt' => ['nullable', 'array', new ValidPromptStructure],
        ];
    }
}
