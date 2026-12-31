<?php

namespace App\Actions\World\Sessions;

use App\Models\World\Sessions\WorldSession;
use Illuminate\Validation\ValidationException;

class LockSessionInRegion
{
    /**
     * The session as it is now, locked until the transaction ends, so the
     * player can't leave the region while something about it is saved.
     *
     * @throws ValidationException when the player is in another region
     */
    public function handle(WorldSession $session, int $regionId): WorldSession
    {
        $locked = WorldSession::lockForUpdate()->findOrFail($session->id);

        if ($locked->region_id !== $regionId) {
            throw ValidationException::withMessages(['regionId' => 'The session is not in this region.']);
        }

        return $locked;
    }
}
