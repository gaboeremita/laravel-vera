<?php

namespace App\Http\Requests\Chat;

use App\Actions\World\Navigation\ResolveSpotStacking;
use App\Actions\World\Navigation\ResolveUserActivity;
use App\Enums\Posture;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SendChatMessageRequest extends FormRequest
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
            'message' => ['required', 'array'],
            'message.content' => ['nullable', 'string'],
            'message.images' => ['sometimes', 'array'],
            'voice_mode' => ['sometimes', 'boolean'],
            'worldId' => ['nullable', 'integer', 'exists:worlds,id'],
            'regionId' => ['nullable', 'integer', 'required_with:worldId'],
            'worldSessionId' => ['nullable', 'integer', 'required_with:positions'],
            'positions' => ['nullable', 'array'],
            'positions.user' => ['sometimes', 'array:x,y,z'],
            'positions.user.x' => ['required_with:positions.user', 'numeric'],
            'positions.user.y' => ['required_with:positions.user', 'numeric'],
            'positions.user.z' => ['required_with:positions.user', 'numeric'],
            'positions.residents' => ['sometimes', 'array'],
            'positions.residents.*' => ['array:x,y,z'],
            'positions.residents.*.x' => ['required', 'numeric'],
            'positions.residents.*.y' => ['required', 'numeric'],
            'positions.residents.*.z' => ['required', 'numeric'],
            'residentPosture' => ['nullable', Rule::enum(Posture::class)],
            'occupiedSpots' => ['nullable', 'array'],
            'occupiedSpots.*' => ['string', 'max:100'],
            ...ResolveUserActivity::rules(),
            ...ResolveUserActivity::rules('residentState'),
            ...ResolveSpotStacking::rules(),
        ];
    }
}
