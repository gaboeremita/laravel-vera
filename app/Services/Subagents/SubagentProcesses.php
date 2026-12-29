<?php

namespace App\Services\Subagents;

use Closure;
use Illuminate\Contracts\Process\InvokedProcess;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Process;
use Illuminate\Support\Facades\Queue;

use function Illuminate\Support\artisan_binary;
use function Illuminate\Support\php_binary;

/**
 * Runs every waiting job of the subagents queue at the same time, each in a
 * process of its own that ends with it.
 */
class SubagentProcesses
{
    /** @var list<InvokedProcess> */
    private array $running = [];

    /**
     * @param  Closure(string, string): void  $onOutput  receives the type and the text of what the processes write
     */
    public function startWaiting(Closure $onOutput): void
    {
        $this->running = array_values(array_filter($this->running, fn (InvokedProcess $process): bool => $process->running()));

        if ($this->running === []) {
            $this->releaseInterrupted();
        }

        // queue:work writes RUNNING when it takes a job, so until then the process is about to take one of those waiting.
        $starting = count(array_filter($this->running, fn (InvokedProcess $process): bool => ! str_contains($process->output(), 'RUNNING')));
        $missing = Queue::connection('subagents')->pendingSize() - $starting;

        for ($started = 0; $started < $missing; $started++) {
            $this->running[] = Process::path(base_path())->forever()->start(
                [php_binary(), artisan_binary(), 'queue:work', 'subagents', '--max-jobs=1', '--stop-when-empty'],
                $onOutput,
            );
        }
    }

    public function stop(): void
    {
        foreach ($this->running as $process) {
            $process->signal(SIGKILL);
        }
    }

    /**
     * Puts back the jobs whose process was killed, which nothing else would
     * finish. A subagent then counts as failed, since it only runs once.
     */
    private function releaseInterrupted(): void
    {
        $connection = config('queue.connections.subagents');

        DB::connection($connection['connection'])->table($connection['table'])
            ->where('queue', $connection['queue'])
            ->whereNotNull('reserved_at')
            ->update(['reserved_at' => null]);
    }
}
