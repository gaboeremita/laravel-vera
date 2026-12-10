<?php

namespace App\Exceptions\World;

use App\Exceptions\RequestRejected;

/**
 * The world has no narrator model and the app has no default one.
 */
class NarratorUnavailable extends RequestRejected {}
