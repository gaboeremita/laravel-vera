<?php

namespace App\Http\Requests;

use App\Enums\AssistantMode;
use App\Enums\BrandLogo;
use App\Enums\Theme;
use App\Models\Ai\AiModel;
use App\Models\Ai\ImageGenModel;
use App\Models\Ai\VideoGenModel;
use App\Models\Ai\VoiceModel;
use App\Rules\OwnProviderModel;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class UpdateSettingsRequest extends FormRequest
{
    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            'theme' => ['sometimes', 'string', Rule::enum(Theme::class)],
            'ai_model_id' => ['sometimes', 'nullable', 'integer', new OwnProviderModel(AiModel::class, $this->user())],
            'subagents_model_id' => ['sometimes', 'nullable', 'integer', new OwnProviderModel(AiModel::class, $this->user())],
            'reviewer_model_id' => ['sometimes', 'nullable', 'integer', new OwnProviderModel(AiModel::class, $this->user())],
            'image_gen_model_id' => ['sometimes', 'nullable', 'integer', new OwnProviderModel(ImageGenModel::class, $this->user())],
            'video_gen_model_id' => ['sometimes', 'nullable', 'integer', new OwnProviderModel(VideoGenModel::class, $this->user())],
            'tts_model_id' => ['sometimes', 'nullable', 'integer', new OwnProviderModel(VoiceModel::class, $this->user())],
            'tts_voice' => ['sometimes', 'nullable', 'string', 'max:100'],
            'discordVoiceResponseMode' => ['sometimes', 'string', 'in:both,voiceOnly,textOnly'],
            'streaming' => ['sometimes', 'array:thinking,replies'],
            'streaming.thinking' => ['required_with:streaming', 'boolean'],
            'streaming.replies' => ['required_with:streaming', 'boolean'],
            'branding' => ['sometimes', 'array:name,mainColor,secondColor,thirdColor,logos'],
            'branding.name' => ['sometimes', 'nullable', 'string', 'max:255'],
            'branding.mainColor' => ['sometimes', 'nullable', 'regex:/^#[0-9a-f]{6}$/i'],
            'branding.secondColor' => ['sometimes', 'nullable', 'regex:/^#[0-9a-f]{6}$/i'],
            'branding.thirdColor' => ['sometimes', 'nullable', 'regex:/^#[0-9a-f]{6}$/i'],
            'branding.logos' => ['sometimes', Rule::array(BrandLogo::cases())],
            'branding.logos.*' => ['nullable', 'file', 'mimes:svg,png,jpg,jpeg,webp', 'max:10480'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function attributes(): array
    {
        return [
            'branding.name' => 'company name',
            'branding.mainColor' => 'main color',
            'branding.secondColor' => 'second color',
            'branding.thirdColor' => 'third color',
            'branding.logos.*' => 'logo file',
        ];
    }

    /**
     * @return array<int, callable>
     */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                if ($validator->errors()->isNotEmpty() || $this->input('ai_model_id') === null || $this->route('assistant')->assistant->mode !== AssistantMode::Agent) {
                    return;
                }

                if (! AiModel::whereKey($this->integer('ai_model_id'))->value('supports_tools')) {
                    $validator->errors()->add('ai_model_id', 'This assistant is in agent mode and requires a model that supports tool-calling.');
                }
            },
            function (Validator $validator): void {
                if ($validator->errors()->isNotEmpty()) {
                    return;
                }

                foreach (['subagents_model_id' => 'Subagents require', 'reviewer_model_id' => 'The reviewer requires'] as $setting => $subject) {
                    if ($this->input($setting) !== null && ! AiModel::whereKey($this->integer($setting))->value('supports_tools')) {
                        $validator->errors()->add($setting, "{$subject} a model that supports tool-calling.");
                    }
                }
            },
        ];
    }
}
