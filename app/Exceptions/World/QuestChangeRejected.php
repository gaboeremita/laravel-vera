<?php

namespace App\Exceptions\World;

use App\Exceptions\RequestRejected;

/**
 * A change the creator asked for that the quest can't take in its current state.
 */
class QuestChangeRejected extends RequestRejected {}
