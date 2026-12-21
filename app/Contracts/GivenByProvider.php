<?php

namespace App\Contracts;

/**
 * A tool whose provider alone decides which assistants get it, such as the
 * creator's tools. Every other tool only reaches the assistants the user
 * picked it for in ToolCatalog.
 */
interface GivenByProvider extends AgentTool {}
