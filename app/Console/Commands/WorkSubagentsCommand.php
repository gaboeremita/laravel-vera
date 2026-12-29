<?php

namespace App\Console\Commands;

use App\Services\Subagents\SubagentProcesses;
use Illuminate\Console\Command;
use Illuminate\Contracts\Filesystem\LockTimeoutException;
use Illuminate\Filesystem\LockableFile;

class WorkSubagentsCommand extends Command
{
    protected $signature = 'subagents:work';

    protected $description = 'Run every subagent that is waiting, all at the same time';

    private bool $shouldStop = false;

    public function handle(SubagentProcesses $processes): int
    {
        $lock = new LockableFile(storage_path('framework/subagents.lock'), 'c+');

        try {
            $lock->getExclusiveLock();
        } catch (LockTimeoutException) {
            $this->components->error('subagents:work is already running.');

            return self::FAILURE;
        }

        $this->trap([SIGINT, SIGTERM, SIGQUIT], function (): void {
            $this->shouldStop = true;
        });
        $this->components->info('Waiting for subagents. Press Ctrl+C to stop.');

        while (! $this->shouldStop) {
            $processes->startWaiting(fn (string $type, string $output) => $this->output->write($output));
            sleep(1);
        }

        $processes->stop();
        $lock->close();

        return self::SUCCESS;
    }
}
