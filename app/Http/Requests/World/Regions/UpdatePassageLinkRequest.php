<?php

namespace App\Http\Requests\World\Regions;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdatePassageLinkRequest extends FormRequest
{
    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            'targetRegionId' => ['required', 'integer', Rule::exists('regions', 'id')->where('world_id', $this->route('world')->id)],
            'targetPassageId' => ['required', 'string', 'max:100'],
        ];
    }
}
