<?php

namespace App\Jobs;

use App\Enums\SubagentStatus;
use App\Models\Conversations\Subagent;
use App\Services\Subagents\SubagentRunner;
use Illuminate\Bus\Batchable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Queue\MaxAttemptsExceededException;
use Illuminate\Queue\TimeoutExceededException;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Runs a subagent once, since every try is paid for.
 */
class RunSubagent implements ShouldQueue
{
    use Batchable, Queueable;

    public int $tries = 1;

    public int $timeout;

    public bool $failOnTimeout = true;

    public bool $deleteWhenMissingModels = true;

    public function __construct(public Subagent $subagent)
    {
        $this->timeout = config('agent.subagent_timeout');
    }

    public function handle(SubagentRunner $runner): void
    {
        $runner->run($this->subagent);
    }

    public function failed(Throwable $exception): void
    {
        Log::error('A subagent failed', [
            'subagent_id' => $this->subagent->id,
            'error' => $exception->getMessage(),
        ]);

        $this->subagent->moveTo(SubagentStatus::Failed, [
            'error' => match (true) {
                $exception instanceof TimeoutExceededException => "It ran out of time after {$this->timeout} seconds.",
                $exception instanceof MaxAttemptsExceededException => 'It was interrupted before it finished.',
                default => $exception->getMessage(),
            },
        ]);
    }
}
