<?php

namespace App\Models\Ai;

use App\Models\User;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

abstract class Provider extends Model
{
    protected $hidden = ['api_key'];

    protected $appends = ['has_key'];

    abstract public function models(): HasMany;

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    protected function hasKey(): Attribute
    {
        return Attribute::get(fn () => ! empty($this->api_key));
    }

    protected function casts(): array
    {
        return ['api_key' => 'encrypted'];
    }
}
