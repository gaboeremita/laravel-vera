<?php

namespace App\Http\Requests\World\Residents;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

class StoreResidentConversationRequest extends FormRequest
{
    /**
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'with' => ['required', 'integer'],
            'line' => ['required', 'string'],
            'expression' => ['nullable', 'array'],
        ];
    }
}
