<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class SaveArchiveRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    /**
     * @return array<string, array<int, string>>
     */
    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:100'],
            'description' => ['required', 'string'],
            'entries' => ['present', 'array'],
            'entries.*.id' => ['sometimes', 'integer'],
            'entries.*.title' => ['required', 'string', 'max:100'],
            'entries.*.content' => ['required', 'string'],
            'entries.*.keywords' => ['nullable', 'array'],
            'entries.*.keywords.*' => ['string', 'max:50'],
            'entries.*.tags' => ['nullable', 'array'],
            'entries.*.tags.*' => ['string', 'max:50'],
        ];
    }
}
