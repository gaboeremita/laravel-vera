<?php

namespace App\Http\Requests\Assistants;

use App\Enums\AssistantBody;
use App\Enums\AssistantPortraitType;
use App\Enums\Posture;
use App\Models\Assistants\Pose;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class StoreAssistantRequest extends AssistantRequest
{
    /**
     * The form is sent with files, so its structured fields arrive as JSON text.
     */
    protected function prepareForValidation(): void
    {
        foreach (['prompt', 'agent_config', 'sentimentDefinitions', 'tools'] as $field) {
            if (is_string($this->input($field))) {
                $this->merge([$field => json_decode($this->input($field), true)]);
            }
        }
    }

    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        $body = AssistantBody::tryFrom((string) $this->input('body')) ?? AssistantBody::Humanoid;
        $hasAvatar = $this->hasAvatar();

        return [
            'name' => ['required', 'string', 'max:255'],
            'slug' => ['required', 'string', 'max:255', Rule::unique('assistants', 'slug')],
            'body' => ['sometimes', Rule::enum(AssistantBody::class)],
            'vrm' => [$this->modelPresence(), 'file', 'extensions:'.$body->modelExtension(), 'max:51200'],
            'emotions' => $hasAvatar ? ['prohibited'] : ['required', 'array', 'min:1'],
            'emotions.*.name' => ['required', 'string', 'max:255', 'distinct'],
            'emotions.*.image' => ['required', 'file', 'image', 'max:10480'],
            'restricted_emotions' => $hasAvatar ? ['prohibited'] : ['sometimes', 'array'],
            'restricted_emotions.*.name' => ['required', 'string', 'max:255', 'distinct'],
            'restricted_emotions.*.image' => ['required', 'file', 'image', 'max:10480'],
            'poses' => $hasAvatar && ! $body->carriesClips() ? ['sometimes', 'array'] : ['prohibited'],
            'poses.*.name' => ['required', 'string', 'max:255'],
            'poses.*.posture' => ['sometimes', Rule::enum(Posture::class)],
            'poses.*.restricted' => ['sometimes', 'boolean'],
            'poses.*.hold' => ['sometimes', 'boolean'],
            'poses.*.animation' => ['sometimes', 'file', 'extensions:vrma,fbx', 'max:10240'],
            ...Pose::blendshapeRules('poses.*.vrm_blendshapes'),
            ...$this->sharedRules($this->input('prompt')),
        ];
    }

    /**
     * @return array<int, callable>
     */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                if ($validator->errors()->isNotEmpty()) {
                    return;
                }

                $poses = $this->collect('poses')->map(fn (array $pose) => ($pose['posture'] ?? Posture::Standing->value).'|'.$pose['name']);
                if ($poses->duplicates()->isNotEmpty()) {
                    $validator->errors()->add('poses', 'Pose names must be unique within each posture.');
                }

                $emotionNames = $this->collect('emotions')->pluck('name');
                if ($emotionNames->intersect($this->collect('restricted_emotions')->pluck('name'))->isNotEmpty()) {
                    $validator->errors()->add('emotions', 'Emotion names must be unique across emotions and restricted_emotions.');
                }

                if (! $this->hasAvatar() && ! $emotionNames->contains('default')) {
                    $validator->errors()->add('emotions', 'A "default" emotion is required.');
                }
            },
        ];
    }

    protected function modelPresence(): string
    {
        return 'sometimes';
    }

    private function hasAvatar(): bool
    {
        return $this->input('portrait_type') === AssistantPortraitType::Avatar3D->value;
    }
}
