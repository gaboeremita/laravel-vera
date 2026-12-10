<?php

namespace App\Http\Requests\World\Regions;

use App\Enums\Theme;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Enum;

class SaveRegionRequest extends FormRequest
{
    protected function prepareForValidation(): void
    {
        if (is_string($this->input('settings'))) {
            $this->merge(['settings' => json_decode($this->input('settings'), true)]);
        }
    }

    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        $region = $this->route('region');

        return [
            'name' => ['required', 'string', 'max:255'],
            'slug' => ['required', 'string', 'max:255', Rule::unique('regions', 'slug')->where('world_id', $this->route('world')->id)->ignore($region)],
            'description' => ['required', 'string'],
            'assistantContextPrompt' => ['required', 'string'],
            'npcContextPrompt' => ['required', 'string'],
            'settings' => ['required', 'array'],
            'settings.theme' => ['required', new Enum(Theme::class)],
            'environment' => [$region === null ? 'required' : 'sometimes', 'file', 'extensions:glb', 'max:51200'],
        ];
    }
}
