<?php

namespace App\Services\Programs;

use Closure;
use Illuminate\Process\InvokedProcess;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Process;
use Illuminate\Support\Number;
use Illuminate\Support\Str;
use RuntimeException;
use Symfony\Component\Process\InputStream;

/**
 * Runs the programs of one agent in a Docker container of their own, without
 * network, files or privileges. What a program defines stays for the next one.
 * Programs reach VERA only through the functions they are given, whose calls
 * and answers are JSON lines (resources/python/runner.py). The container ends
 * with this object, or by itself when VERA's process is gone.
 */
class PythonContainer
{
    private const string IMAGE = 'vera-python';

    /**
     * What Docker exits with when it can't start a container, and a shell when it can't find Docker.
     */
    private const array START_FAILURES = [125, 126, 127];

    private const int KILLED = 137;

    /**
     * Keeps a program from filling VERA's memory with a line that never ends.
     */
    private const int LONGEST_LINE_BYTES = 10_000_000;

    private ?InvokedProcess $process = null;

    private ?InputStream $input = null;

    private string $name = '';

    public function __destruct()
    {
        $this->stop();
    }

    /**
     * Whether what earlier programs defined is still there.
     */
    public function isRunning(): bool
    {
        return $this->process?->running() ?? false;
    }

    /**
     * @param  list<string>  $functions  the names of the functions it can call
     * @param  array<string, string>  $modules  the code it can import, by path
     * @param  Closure(string, array<string, mixed>): (array{result: string}|array{error: string})  $answer
     * @return array{printed: string, result: ?string}|array{printed?: string, error: string}
     *
     * @throws RuntimeException when no program can run
     */
    public function run(string $code, array $functions, array $modules, Closure $answer): array
    {
        if (! $this->isRunning()) {
            $this->start();
        }

        $isFinished = false;

        try {
            $this->input->write($this->line(['code' => $code, 'functions' => $functions, 'modules' => (object) $modules]));
            $ending = $this->ending($answer);
            $isFinished = isset($ending['printed']);

            return $ending;
        } finally {
            if (! $isFinished) {
                $this->stop();
            }
        }
    }

    private function start(): void
    {
        $this->stop();
        $this->name = 'vera-program-'.Str::lower(Str::random(12));
        $this->input = new InputStream;
        $this->process = Process::forever()->input($this->input)->start($this->command());
    }

    /**
     * Answers the calls of the program until it ends or has to be stopped.
     *
     * @param  Closure(string, array<string, mixed>): (array{result: string}|array{error: string})  $answer
     * @return array{printed: string, result: ?string}|array{printed?: string, error: string}
     */
    private function ending(Closure $answer): array
    {
        $timeout = config('agent.program_timeout');
        $stopsAt = microtime(true) + $timeout;
        $received = '';

        do {
            $isRunning = $this->isRunning();
            $received .= $this->process->latestOutput();

            while (($end = strpos($received, "\n")) !== false) {
                $message = json_decode(substr($received, 0, $end), true, flags: JSON_THROW_ON_ERROR);
                $received = substr($received, $end + 1);

                if (isset($message['end'])) {
                    return $message['end'];
                }

                $this->input->write($this->line($answer($message['call'], $message['arguments'])));
            }

            if (strlen($received) > self::LONGEST_LINE_BYTES) {
                return ['error' => 'The program returned more than '.Number::fileSize(self::LONGEST_LINE_BYTES).' at once.'];
            }

            if (microtime(true) >= $stopsAt) {
                return ['error' => "The program was stopped after {$timeout} seconds."];
            }

            usleep(5000);
        } while ($isRunning);

        return $this->failure($this->process->wait()->exitCode(), Str::substr($this->process->errorOutput(), -2000));
    }

    public function stop(): void
    {
        if ($this->process === null) {
            return;
        }

        $this->input->close();
        $this->process->stop(0);
        $this->remove();
        $this->process = null;
    }

    /**
     * `timeout` ends a program that never does, when VERA's process was killed and can't stop it.
     *
     * @return list<string>
     */
    private function command(): array
    {
        $memory = config('agent.program_memory').'m';

        return [
            config('agent.docker_binary'), 'run', '--rm', '--interactive', '--name', $this->name, '--pull', 'never',
            '--network', 'none', '--read-only', '--tmpfs', '/tmp:size=64m,noexec,nosuid',
            '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges', '--security-opt', 'seccomp=builtin',
            '--memory', $memory, '--memory-swap', $memory,
            '--cpus', (string) config('agent.program_cpus'), '--pids-limit', (string) config('agent.program_processes'),
            '--log-driver', 'none',
            self::IMAGE, 'timeout', '--signal=KILL', (string) (config('agent.subagent_timeout') + config('agent.subagent_grace')), 'python', '/app/runner.py',
        ];
    }

    /**
     * @return array{error: string}
     */
    private function failure(?int $exitCode, string $errors): array
    {
        if (in_array($exitCode, self::START_FAILURES, true)) {
            throw new RuntimeException('Programs can\'t run, because Docker failed: '.trim($errors));
        }

        return ['error' => $exitCode === self::KILLED
            ? 'The program was stopped because it needed more than '.config('agent.program_memory').' MB of memory.'
            : trim("The program ended early with exit code {$exitCode}. {$errors}")];
    }

    /**
     * Ends whatever is left running. The container may already be gone.
     */
    private function remove(): void
    {
        $result = Process::run([config('agent.docker_binary'), 'rm', '--force', $this->name]);

        if ($result->failed() && ! Str::contains($result->errorOutput(), ['No such container', 'already in progress'])) {
            Log::error("The container {$this->name} could not be removed: {$result->errorOutput()}");
        }
    }

    /**
     * @param  array<string, mixed>  $message
     */
    private function line(array $message): string
    {
        return json_encode($message, JSON_THROW_ON_ERROR)."\n";
    }
}
