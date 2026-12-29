<?php

namespace App\Http\Resources\Archives;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * An archive in a list, with how much it holds and who uses it.
 */
class ArchiveResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'description' => $this->description,
            'entryCount' => $this->whenCounted('entries'),
            'documentCount' => $this->whenCounted('documents'),
            'assistantNames' => $this->whenLoaded('assistants', fn () => $this->assistants->pluck('name')),
        ];
    }
}
