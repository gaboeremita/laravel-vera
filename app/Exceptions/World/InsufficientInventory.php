<?php

namespace App\Exceptions\World;

use App\Exceptions\RequestRejected;

/**
 * Whoever should hand over credits or items holds fewer than that.
 */
class InsufficientInventory extends RequestRejected {}
