<?php

namespace App\Http\Requests;

use App\Enums\AssistantMode;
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
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            'theme' => ['sometimes', 'string', Rule::enum(Theme::class)],
            'ai_model_id' => ['sometimes', 'nullable', 'integer', new OwnProviderModel(AiModel::class, $this->user())],
            'image_gen_model_id' => ['sometimes', 'nullable', 'integer', new OwnProviderModel(ImageGenModel::class, $this->user())],
            'video_gen_model_id' => ['sometimes', 'nullable', 'integer', new OwnProviderModel(VideoGenModel::class, $this->user())],
            'tts_model_id' => ['sometimes', 'nullable', 'integer', new OwnProviderModel(VoiceModel::class, $this->user())],
            'tts_voice' => ['sometimes', 'nullable', 'string', 'max:100'],
            'discordVoiceResponseMode' => ['sometimes', 'string', 'in:both,voiceOnly,textOnly'],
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
        ];
    }
}
