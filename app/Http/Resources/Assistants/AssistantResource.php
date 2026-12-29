<?php

namespace App\Http\Resources\Assistants;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class AssistantResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        [$restrictedEmotions, $emotions] = $this->emotions->partition(fn ($emotion) => $emotion->restricted);

        return [
            'id' => $this->id,
            'name' => $this->name,
            'slug' => $this->slug,
            'description' => $this->description,
            'opening_message' => $this->opening_message,
            'prompt' => $this->prompt,
            'agent_config' => [...($this->agent_config ?? []), 'termRules' => $this->termRuleSettings()],
            'archive_id' => $this->archive_id,
            'mode' => $this->mode,
            'portrait_type' => $this->portrait_type->value,
            'hovers' => $this->hovers,
            'shimmers' => $this->shimmers,
            'shows_sources' => $this->shows_sources,
            'body' => $this->body->value,
            'vrm_url' => $this->vrm?->url,
            'vrm_original_name' => $this->vrm?->original_name,
            'vrm_lod_url' => $this->vrm?->lod_url,
            'image_url' => $this->cardImage?->url,
            'emotions' => EmotionResource::collection($emotions->values()),
            'restricted_emotions' => EmotionResource::collection($restrictedEmotions->values()),
            'poses' => PoseResource::collection($this->poses),
            'tools' => $this->toolNames(),
            'sentimentDefinitions' => $this->sentiment_definitions ?? [],
        ];
    }
}
