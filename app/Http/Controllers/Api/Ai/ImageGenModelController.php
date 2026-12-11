<?php

namespace App\Http\Controllers\Api\Ai;

use App\Models\User;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ImageGenModelController extends ProviderModelController
{
    protected function providers(User $user): HasMany
    {
        return $user->imageGenProviders();
    }
}
