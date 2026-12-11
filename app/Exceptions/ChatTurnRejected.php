<?php

namespace App\Exceptions;

/**
 * A chat message the assistant can't answer as sent, such as a command
 * without its description or an assistant set up without a model it needs.
 */
class ChatTurnRejected extends RequestRejected {}
