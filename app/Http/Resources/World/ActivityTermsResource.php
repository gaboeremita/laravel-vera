<?php

namespace App\Http\Resources\World;

use App\Models\World\Activities\ActivityTerms;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin ActivityTerms
 */
class ActivityTermsResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'objectId' => $this->object_id,
            'activityId' => $this->activity_id,
            'responses' => $this->responseList(),
            'vendorResidentId' => $this->vendor_resident_id,
        ];
    }
}
