<?php

namespace App\Http\Requests\World;

use App\Actions\World\Navigation\ResolveSpotStacking;
use App\Actions\World\Navigation\ResolveUserActivity;
use App\Enums\Posture;
use App\Http\Requests\Chat\SendChatMessageRequest;
use Illuminate\Validation\Rule;

class SendWorldChatMessageRequest extends SendChatMessageRequest
{
    /**
     * A chat message with what the world view sends about the scene around it.
     *
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            ...parent::rules(),
            'regionId' => ['required', 'integer'],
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
