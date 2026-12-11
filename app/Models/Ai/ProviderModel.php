<?php

namespace App\Models\Ai;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

abstract class ProviderModel extends Model
{
    abstract public function provider(): BelongsTo;

    public function scopeOwnedBy(Builder $query, int $userId): void
    {
        $query->whereRelation('provider', 'user_id', $userId);
    }

    protected function casts(): array
    {
        return ['config' => 'array'];
    }
}
