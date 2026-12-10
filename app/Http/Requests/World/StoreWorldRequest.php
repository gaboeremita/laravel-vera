<?php

namespace App\Http\Requests\World;

use App\Helpers\SentimentDefinitions;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreWorldRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:255'],
            'slug' => ['required', 'string', 'max:255', Rule::unique('worlds', 'slug')->where(fn ($query) => $query->whereIn('id', $this->user()->worlds()->pluck('worlds.id')))],
            'description' => ['required', 'string'],
            'assistantContextPrompt' => ['required', 'string'],
            'npcContextPrompt' => ['required', 'string'],
            'creatorPassword' => ['nullable', 'string', 'min:8', 'max:200'],
            ...SentimentDefinitions::rules(),
        ];
    }
}
