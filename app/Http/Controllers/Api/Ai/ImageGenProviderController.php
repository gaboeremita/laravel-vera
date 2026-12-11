<?php

namespace App\Http\Controllers\Api\Ai;

use App\Enums\ImageGenProviderFormat;
use App\Models\User;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ImageGenProviderController extends ProviderController
{
    protected function providers(User $user): HasMany
    {
        return $user->imageGenProviders();
    }

    protected function formatEnum(): string
    {
        return ImageGenProviderFormat::class;
    }
}
