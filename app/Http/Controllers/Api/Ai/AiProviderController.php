<?php

namespace App\Http\Controllers\Api\Ai;

use App\Enums\AiProviderFormat;
use App\Models\User;
use Illuminate\Database\Eloquent\Relations\HasMany;

class AiProviderController extends ProviderController
{
    protected function providers(User $user): HasMany
    {
        return $user->aiProviders();
    }

    protected function formatEnum(): string
    {
        return AiProviderFormat::class;
    }
}
