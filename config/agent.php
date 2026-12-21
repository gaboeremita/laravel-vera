<?php

return [

    'tool_timeout' => (int) env('AGENT_TOOL_TIMEOUT', 60),

    'step_limit' => (int) env('AGENT_STEP_LIMIT', 25),

    'mcp_tool_timeout' => (int) env('AGENT_MCP_TOOL_TIMEOUT', 90),

    'tool_retry_attempts' => (int) env('AGENT_TOOL_RETRY_ATTEMPTS', 3),

    'max_subagents' => (int) env('AGENT_MAX_SUBAGENTS', 25),

    'subagent_timeout' => (int) env('AGENT_SUBAGENT_TIMEOUT', 900),

    'program_timeout' => (int) env('AGENT_PROGRAM_TIMEOUT', 300),

    'program_memory' => (int) env('AGENT_PROGRAM_MEMORY', 512),

    'program_cpus' => (float) env('AGENT_PROGRAM_CPUS', 1),

    'program_processes' => (int) env('AGENT_PROGRAM_PROCESSES', 64),

    'program_output' => (int) env('AGENT_PROGRAM_OUTPUT', 30000),

    'docker_binary' => env('AGENT_DOCKER_BINARY', 'docker'),

    'progress_cache_ttl' => (int) env('AGENT_PROGRESS_CACHE_TTL', 10),

];
