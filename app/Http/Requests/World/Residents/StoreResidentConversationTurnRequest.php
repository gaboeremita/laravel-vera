<?php

namespace App\Http\Requests\World\Residents;

use App\Enums\Posture;
use App\Helpers\Points;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreResidentConversationTurnRequest extends FormRequest
{
    /**
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'positions' => ['nullable', 'array'],
            ...Points::rules('positions.user', 'sometimes'),
            'positions.residents' => ['sometimes', 'array'],
            ...Points::rules('positions.residents.*'),
            'postures' => ['nullable', 'array'],
            'postures.*' => [Rule::enum(Posture::class)],
        ];
    }
}
