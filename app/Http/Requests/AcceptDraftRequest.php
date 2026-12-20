<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class AcceptDraftRequest extends FormRequest
{
    /**
     * @return array<string, array<int, string>>
     */
    public function rules(): array
    {
        return [
            ...SaveArchiveRequest::entryRules(),
            'replacedEntryId' => ['nullable', 'integer'],
        ];
    }
}
