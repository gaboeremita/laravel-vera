<?php

namespace App\Exceptions;

use RuntimeException;

/**
 * Ends the run of a subagent the user stopped.
 */
class SubagentStopped extends RuntimeException {}
