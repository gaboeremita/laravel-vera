<?php

namespace App\Contracts;

/**
 * A tool whose closing reply is all the user reads. What the model wrote on
 * the way to it is kept with its thinking.
 */
interface GivesWholeReply extends EndsTurn {}
