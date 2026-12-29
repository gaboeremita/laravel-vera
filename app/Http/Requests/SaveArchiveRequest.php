<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Arr;

class SaveArchiveRequest extends FormRequest
{
    /**
     * @return array<string, array<int, string>>
     */
    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:100'],
            'description' => ['required', 'string'],
            'retrievalLimit' => ['sometimes', 'integer', 'min:1'],
            'entries' => ['present', 'array'],
            'entries.*.id' => ['sometimes', 'integer'],
            ...Arr::prependKeysWith(self::entryRules(), 'entries.*.'),
            'removedEntryIds' => ['sometimes', 'array'],
            'removedEntryIds.*' => ['integer'],
        ];
    }

    /**
     * @return array<string, array<int, string>>
     */
    public static function entryRules(): array
    {
        return [
            'title' => ['required', 'string', 'max:100'],
            'content' => ['required', 'string'],
            'keywords' => ['nullable', 'array'],
            'keywords.*' => ['string', 'max:50'],
            'tags' => ['nullable', 'array'],
            'tags.*' => ['string', 'max:50'],
        ];
    }
}
