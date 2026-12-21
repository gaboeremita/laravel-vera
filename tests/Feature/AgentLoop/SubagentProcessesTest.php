<?php

use App\Services\Subagents\SubagentProcesses;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Process;
use Illuminate\Support\Facades\Queue;

uses(RefreshDatabase::class);

beforeEach(function () {
    config(['queue.connections.subagents.driver' => 'database']);
    $this->processes = app(SubagentProcesses::class);
});

it('starts a process for each waiting job, and none twice', function () {
    Process::fake(['*' => Process::describe()->runsFor(iterations: 10)]);
    foreach (range(1, 3) as $job) {
        Queue::connection('subagents')->pushRaw('{}');
    }

    $this->processes->startWaiting(fn () => null);
    $this->processes->startWaiting(fn () => null);

    Process::assertRanTimes(fn ($process) => in_array('queue:work', $process->command, true), 3);
});

it('puts back a job whose process was killed', function () {
    Process::fake();
    Queue::connection('subagents')->pushRaw('{}');
    DB::table('jobs')->update(['reserved_at' => now()->timestamp]);

    $this->processes->startWaiting(fn () => null);

    expect(Queue::connection('subagents')->reservedSize())->toBe(0);
    Process::assertRanTimes(fn () => true, 1);
});
