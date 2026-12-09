<?php

namespace App\Http\Requests\World;

use App\Enums\Theme;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Enum;

class UpdateRegionRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    protected function prepareForValidation(): void
    {
        if (is_string($this->input('settings'))) {
            $this->merge(['settings' => json_decode($this->input('settings'), true)]);
        }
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
            'slug' => ['required', 'string', 'max:255', Rule::unique('regions', 'slug')->where('world_id', $this->route('world')->id)->ignore($this->route('region'))],
            'description' => ['required', 'string'],
            'assistantContextPrompt' => ['required', 'string'],
            'npcContextPrompt' => ['required', 'string'],
            'settings' => ['required', 'array'],
            'settings.theme' => ['required', new Enum(Theme::class)],
            'environment' => ['sometimes', 'file', 'extensions:glb', 'max:51200'],
        ];
    }
}
