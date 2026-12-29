<?php

return [

    'tool_timeout' => (int) env('AGENT_TOOL_TIMEOUT', 60),

    'step_limit' => (int) env('AGENT_STEP_LIMIT', 25),

    'long_task_step_limit' => (int) env('AGENT_LONG_TASK_STEP_LIMIT', 50),

    'extra_steps' => (int) env('AGENT_EXTRA_STEPS', 25),

    'mcp_tool_timeout' => (int) env('AGENT_MCP_TOOL_TIMEOUT', 90),

    'mcp_result_size' => (int) env('AGENT_MCP_RESULT_SIZE', 32),

    'tool_retry_attempts' => (int) env('AGENT_TOOL_RETRY_ATTEMPTS', 3),

    'max_subagents' => (int) env('AGENT_MAX_SUBAGENTS', 25),

    'subagent_timeout' => (int) env('AGENT_SUBAGENT_TIMEOUT', 900),

    'subagent_grace' => (int) env('AGENT_SUBAGENT_GRACE', 600),

    'program_timeout' => (int) env('AGENT_PROGRAM_TIMEOUT', 300),

    'program_memory' => (int) env('AGENT_PROGRAM_MEMORY', 512),

    'program_cpus' => (float) env('AGENT_PROGRAM_CPUS', 1),

    'program_processes' => (int) env('AGENT_PROGRAM_PROCESSES', 64),

    'program_output' => (int) env('AGENT_PROGRAM_OUTPUT', 30000),

    'shown_table' => (int) env('AGENT_SHOWN_TABLE', 6000),
    'docker_binary' => env('AGENT_DOCKER_BINARY', 'docker'),

    // Only matters when a process dies during a tool call, so it is longer than any call takes.
    'progress_cache_ttl' => (int) env('AGENT_PROGRESS_CACHE_TTL', 3600),

];
