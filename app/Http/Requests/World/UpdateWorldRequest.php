<?php

namespace App\Http\Requests\World;

use App\Models\Ai\AiProvider;
use App\Models\World\World;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class UpdateWorldRequest extends FormRequest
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
            'slug' => ['required', 'string', 'max:255', Rule::unique('worlds', 'slug')->where(fn ($query) => $query->whereIn('id', $this->user()->worlds()->pluck('worlds.id')))->ignore($this->route('world'))],
            'description' => ['required', 'string'],
            'assistantContextPrompt' => ['required', 'string'],
            'npcContextPrompt' => ['required', 'string'],
            'spawnRegionId' => ['nullable', 'integer', 'required_with:spawnPassageId'],
            'spawnPassageId' => ['nullable', 'string', 'required_with:spawnRegionId'],
            'reviewReveals' => ['sometimes', 'boolean'],
            'creatorPassword' => ['nullable', 'string', 'min:8', 'max:200'],
            'clearCreatorPassword' => ['sometimes', 'boolean'],
            'narratorModelId' => ['nullable', 'integer', Rule::exists('ai_models', 'id')->whereIn('provider_id', AiProvider::where('user_id', $this->user()->id)->pluck('id')->all())],
            ...self::sentimentDefinitionRules(),
        ];
    }

    /**
     * The sentiment definitions of a world or an assistant: each name becomes
     * a key in the tool calls that change it, so it is a plain word that never
     * collides with the reason. renamedFrom names the sentiment it was before.
     *
     * @return array<string, array<int, mixed>>
     */
    public static function sentimentDefinitionRules(): array
    {
        return [
            'sentimentDefinitions' => ['sometimes', 'array', 'list', 'max:12'],
            'sentimentDefinitions.*' => ['array'],
            'sentimentDefinitions.*.name' => ['required', 'string', 'max:40', 'regex:/^[A-Za-z][A-Za-z0-9 _-]*$/', 'distinct:ignore_case', Rule::notIn(['reason'])],
            'sentimentDefinitions.*.description' => ['required', 'string', 'max:500'],
            'sentimentDefinitions.*.renamedFrom' => ['nullable', 'string'],
        ];
    }

    /**
     * @return array<int, callable>
     */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                if ($validator->errors()->isNotEmpty() || $this->input('spawnRegionId') === null) {
                    return;
                }

                /** @var World $world */
                $world = $this->route('world');
                $region = $world->regions()->find($this->integer('spawnRegionId'));
                if ($region?->passage($this->string('spawnPassageId')->toString()) === null) {
                    $validator->errors()->add('spawnPassageId', 'The spawn point must be a passage of a region of this world.');
                }
            },
        ];
    }
}
