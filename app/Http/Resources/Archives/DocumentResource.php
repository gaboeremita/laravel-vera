<?php

namespace App\Http\Resources\Archives;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class DocumentResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'size' => $this->whenHas('size'),
            'content' => $this->whenHas('content'),
            'updatedAt' => $this->updated_at,
            'draftingStatus' => $this->drafting_status,
            'draftingError' => $this->drafting_error,
            'draftCount' => $this->whenCounted('drafts'),
        ];
    }
}
