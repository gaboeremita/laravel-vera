<?php

namespace App\Http\Requests\World\Sessions;

use Illuminate\Foundation\Http\FormRequest;

class TravelRequest extends FormRequest
{
    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            'regionId' => ['required', 'integer'],
            'passageId' => ['required', 'string', 'max:100'],
            'followerIds' => ['sometimes', 'array', 'max:20'],
            'followerIds.*' => ['integer', 'distinct'],
        ];
    }
}
