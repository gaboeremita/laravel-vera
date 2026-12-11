<?php

namespace App\Http\Requests\World\Residents;

use App\Actions\World\Navigation\ResolveSpotStacking;
use App\Actions\World\Navigation\ResolveUserActivity;
use App\Enums\Posture;
use App\Helpers\Points;
use App\Models\World\Residents\ResidentActivity;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreResidentDecisionRequest extends FormRequest
{
    /**
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'positions' => ['nullable', 'array'],
            ...Points::rules('positions.user', 'sometimes'),
            'positions.residents' => ['sometimes', 'array'],
            ...Points::rules('positions.residents.*'),
            'residentPosture' => ['nullable', Rule::enum(Posture::class)],
            'occupiedSpots' => ['nullable', 'array'],
            'occupiedSpots.*' => ['string', 'max:100'],
            'userBusyWith' => ['nullable', 'integer'],
            'busyResidents' => ['nullable', 'array'],
            'busyResidents.*.id' => ['required', 'integer'],
            'busyResidents.*.talkingWith' => ['nullable', 'integer'],
            'previous' => ['nullable', 'array'],
            'previous.activityId' => ['required_with:previous', 'integer'],
            'previous.outcome' => ['required_with:previous', Rule::in(ResidentActivity::OUTCOMES)],
            'previous.reason' => ['nullable', 'string', 'max:500'],
            ...ResolveUserActivity::rules(),
            ...ResolveUserActivity::rules('residentState'),
            ...ResolveSpotStacking::rules(),
        ];
    }
}
