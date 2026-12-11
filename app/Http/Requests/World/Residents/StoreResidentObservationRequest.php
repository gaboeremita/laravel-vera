<?php

namespace App\Http\Requests\World\Residents;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

class StoreResidentObservationRequest extends FormRequest
{
    /**
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'line' => ['required', 'string'],
            'expression' => ['nullable', 'array'],
        ];
    }
}
