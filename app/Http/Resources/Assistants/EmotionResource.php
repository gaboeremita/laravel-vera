<?php

namespace App\Http\Resources\Assistants;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class EmotionResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'image_url' => $this->image?->url,
            'video_url' => $this->whenLoaded('video', fn () => $this->video?->url),
            'vrm_blendshapes' => $this->vrm_blendshapes,
        ];
    }
}
