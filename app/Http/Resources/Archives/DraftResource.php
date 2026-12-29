<?php

namespace App\Http\Resources\Archives;

use App\Actions\Archives\CheckDraft;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class DraftResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'title' => $this->title,
            'content' => $this->content,
            'keywords' => $this->keywords,
            'tags' => $this->tags,
            'excerpt' => $this->excerpt,
            ...app(CheckDraft::class)->handle($this->resource, $this->document->content),
            'closestEntry' => $this->closestEntry?->only(['id', 'title', 'content']),
        ];
    }
}
