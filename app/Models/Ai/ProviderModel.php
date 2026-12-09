<?php

namespace App\Models\Ai;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

abstract class ProviderModel extends Model
{
    abstract public function provider(): BelongsTo;

    protected function casts(): array
    {
        return ['config' => 'array'];
    }
}
