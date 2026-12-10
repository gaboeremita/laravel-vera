<?php

namespace App\Http\Requests\World\Residents;

use App\Actions\World\Navigation\ResolveSpotStacking;
use App\Actions\World\Navigation\ResolveUserActivity;
use App\Enums\Posture;
use App\Helpers\Points;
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
            ...Points::rules('positions.user', 'sometimes'),
            'positions.residents' => ['sometimes', 'array'],
            ...Points::rules('positions.residents.*'),
            'residentPosture' => ['nullable', Rule::enum(Posture::class)],
            'occupiedSpots' => ['nullable', 'array'],
            'occupiedSpots.*' => ['string', 'max:100'],
            ...ResolveUserActivity::rules(),
            ...ResolveUserActivity::rules('residentState'),
            ...ResolveSpotStacking::rules(),
        ];
    }
}
