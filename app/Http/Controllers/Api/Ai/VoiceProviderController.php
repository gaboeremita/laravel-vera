<?php

namespace App\Http\Controllers\Api\Ai;

use App\Enums\VoiceProviderFormat;
use App\Models\User;
use App\Rules\ValidPromptStructure;
use Illuminate\Database\Eloquent\Relations\HasMany;

class VoiceProviderController extends ProviderController
{
    protected function providers(User $user): HasMany
    {
        return $user->voiceProviders();
    }

    protected function formatEnum(): string
    {
        return VoiceProviderFormat::class;
    }

    protected function typeRules(): array
    {
        return [
            'instructions' => ['nullable', 'string'],
            'prompt' => ['nullable', 'array', new ValidPromptStructure],
        ];
    }
}
