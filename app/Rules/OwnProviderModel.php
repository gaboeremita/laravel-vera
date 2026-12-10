<?php

namespace App\Rules;

use App\Models\Ai\ProviderModel;
use App\Models\User;
use Closure;
use Illuminate\Contracts\Validation\ValidationRule;

class OwnProviderModel implements ValidationRule
{
    /**
     * @param  class-string<ProviderModel>  $modelClass
     */
    public function __construct(
        private readonly string $modelClass,
        private readonly User $user,
    ) {}

    /**
     * The value is the id of a model of one of the user's own providers.
     */
    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        if (! is_numeric($value) || $this->modelClass::ownedBy($this->user->id)->whereKey($value)->doesntExist()) {
            $fail('validation.exists')->translate();
        }
    }
}
