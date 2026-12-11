<?php

namespace App\Http\Resources\Assistants;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * An assistant or NPC as a card in a collection.
 */
class AssistantSummaryResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'slug' => $this->slug,
            'description' => $this->description,
            'kind' => $this->kind->value,
            'body' => $this->body->value,
            'portrait_type' => $this->portrait_type->value,
            'vrm_url' => $this->vrm?->url,
            'image_url' => $this->cardImage?->url ?? $this->whenLoaded('emotions', fn () => $this->emotions->firstWhere('name', 'default')?->image?->url, null),
            'conversations_count' => $this->whenCounted('conversations'),
            'last_activity' => $this->whenHas('last_activity'),
        ];
    }
}
