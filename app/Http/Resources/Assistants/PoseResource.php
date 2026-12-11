<?php

namespace App\Http\Resources\Assistants;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PoseResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'posture' => $this->posture->value,
            'restricted' => $this->restricted,
            'hold' => $this->hold,
            'vrm_blendshapes' => $this->vrm_blendshapes,
            'animation_url' => $this->animationFile?->url,
            'animation_original_name' => $this->animationFile?->original_name,
        ];
    }
}
