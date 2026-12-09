<?php

namespace App\Http\Resources\World;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class WorldResidentResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'regionId' => $this->region_id,
            'assistant' => [
                'id' => $this->assistant->id,
                'name' => $this->assistant->name,
                'kind' => $this->assistant->kind->value,
                'body' => $this->assistant->body->value,
                'vrmUrl' => $this->assistant->vrm?->url,
                'vrmLodUrl' => $this->assistant->vrm?->lod_url,
                'hovers' => $this->assistant->hovers,
                'shimmers' => $this->assistant->shimmers,
                'openingMessage' => $this->assistant->opening_message,
                'poses' => $this->assistant->relationLoaded('poses')
                    ? $this->assistant->poses->map(fn ($pose) => [
                        'name' => $pose->name,
                        'posture' => $pose->posture->value,
                        'hold' => $pose->hold,
                        'vrmBlendshapes' => $pose->vrm_blendshapes,
                        'animationUrl' => $pose->animationFile?->url,
                    ])->values()
                    : [],
            ],
            'position' => $this->position,
            'rotation' => $this->rotation,
            'behavior' => $this->behavior->value,
            'behaviorSettings' => $this->behavior_settings,
            'openingMessage' => $this->opening_message,
            'customPrompt' => $this->custom_prompt,
            'publicDescription' => $this->public_description,
            'zoneAccess' => ['tags' => $this->accessTags(), 'zones' => $this->accessZoneIds()],
        ];
    }
}
