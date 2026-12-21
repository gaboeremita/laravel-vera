<?php

namespace App\Services\AgentLoop;

use App\Contracts\AgentTool;
use RuntimeException;
use Throwable;

/**
 * Runs one tool call, with the tool's own time limit and number of attempts.
 */
class ToolExecutor
{
    /**
     * @param  array<string, mixed>  $arguments
     * @return array<string, mixed>
     */
    public function execute(AgentTool $tool, array $arguments): array
    {
        $attempts = $tool->retryAttempts();

        for ($attempt = 1; $attempt <= $attempts; $attempt++) {
            try {
                return $this->executeWithTimeout($tool, $arguments);
            } catch (Throwable $e) {
                if ($attempt === $attempts) {
                    throw $e;
                }
            }
        }

        throw new RuntimeException('Unreachable.');
    }

    /**
     * A queue worker limits its jobs with the same alarm, and so does a tool
     * that calls other tools. When that limit comes first it stays in place;
     * otherwise the time it has left is set again after the call.
     *
     * @param  array<string, mixed>  $arguments
     * @return array<string, mixed>
     */
    private function executeWithTimeout(AgentTool $tool, array $arguments): array
    {
        if (! function_exists('pcntl_alarm') || ! function_exists('pcntl_signal') || ! function_exists('pcntl_async_signals') || ! function_exists('pcntl_signal_get_handler')) {
            throw new RuntimeException('Tool call timeout enforcement requires the pcntl extension.');
        }

        $timeout = $tool->timeoutSeconds();
        $secondsLeft = pcntl_alarm(0);

        if ($secondsLeft > 0 && $secondsLeft <= $timeout) {
            pcntl_alarm($secondsLeft);

            return $tool->handle($arguments);
        }

        $previousHandler = pcntl_signal_get_handler(SIGALRM);

        pcntl_async_signals(true);
        pcntl_signal(SIGALRM, function () use ($timeout): never {
            throw new RuntimeException("Tool call timed out after {$timeout} seconds.");
        });
        $startedAt = hrtime(true);
        pcntl_alarm($timeout);

        try {
            return $tool->handle($arguments);
        } finally {
            pcntl_alarm(0);
            pcntl_signal(SIGALRM, $previousHandler);
            if ($secondsLeft > 0) {
                pcntl_alarm(max(1, $secondsLeft - intdiv(hrtime(true) - $startedAt, 1_000_000_000)));
            }
        }
    }
}
