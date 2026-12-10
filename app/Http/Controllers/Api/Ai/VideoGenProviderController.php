<?php

namespace App\Http\Controllers\Api\Ai;

use App\Enums\VideoGenProviderFormat;
use App\Models\User;
use Illuminate\Database\Eloquent\Relations\HasMany;

class VideoGenProviderController extends ProviderController
{
    protected function providers(User $user): HasMany
    {
        return $user->videoGenProviders();
    }

    protected function formatEnum(): string
    {
        return VideoGenProviderFormat::class;
    }
}
