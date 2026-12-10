<?php

namespace App\Http\Resources\World;

use App\Actions\World\Activities\ActivityUse;
use App\Models\World\Facts\KnownFact;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * What came of the player using an activity.
 *
 * @property array{allowed: bool, use: ?ActivityUse, inventory: array<string, mixed>, changes: array<string, mixed>} $resource
 */
class ActivityOutcomeResource extends JsonResource
{
    public static $wrap = null;

    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $use = $this->resource['use'];

        return [
            'allowed' => $this->resource['allowed'],
            'narration' => $use?->narration,
            'action' => $use?->action,
            'inventory' => $this->resource['inventory'],
            'changes' => $this->resource['changes'],
            'learnedFacts' => array_map(fn (KnownFact $known) => $known->toPayload(), $use?->learnedFacts ?? []),
            'objectState' => $use?->objectStateChanged ? ['regionId' => $use->region->id, 'objectId' => $use->objectId, 'state' => $use->objectState()->state] : null,
        ];
    }
}
