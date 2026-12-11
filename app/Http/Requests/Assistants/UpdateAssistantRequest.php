<?php

namespace App\Http\Requests\Assistants;

use Illuminate\Validation\Rule;

class UpdateAssistantRequest extends AssistantRequest
{
    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        $assistant = $this->route('assistant')->assistant;

        return [
            'name' => ['sometimes', 'string', 'max:255'],
            'slug' => ['sometimes', 'string', 'max:255', Rule::unique('assistants', 'slug')->ignore($assistant)],
            ...$this->sharedRules($this->input('prompt') ?? $assistant->prompt),
        ];
    }
}
