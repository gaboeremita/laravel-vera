<?php

namespace App\Http\Requests\World;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

class StoreResidentConversationRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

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
