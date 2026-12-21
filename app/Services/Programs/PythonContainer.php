<?php

namespace App\Services\Programs;

use Closure;
use Illuminate\Process\Exceptions\ProcessTimedOutException;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Process;
use Illuminate\Support\Number;
use Illuminate\Support\Str;
use RuntimeException;
use Symfony\Component\Process\InputStream;

/**
 * Runs a Python program in a Docker container of its own, without network,
 * files or privileges. The program reaches VERA only through the functions it
 * is given, whose calls and answers are JSON lines (resources/python/runner.py).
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

    /**
     * @param  list<string>  $functions  the names of the functions it can call
     * @param  Closure(string, array<string, mixed>): array{result: string}|array{error: string}  $answer
     * @return array{printed: string, result: ?string}|array{printed?: string, error: string}
     *
     * @throws RuntimeException when no program can run
     */
    public function run(string $code, array $functions, Closure $answer): array
    {
        $name = 'vera-program-'.Str::lower(Str::random(12));
        $timeout = config('agent.program_timeout');
        $input = new InputStream;
        $input->write($this->line(['code' => $code, 'functions' => $functions]));
        $received = '';
        $errors = '';

        $process = Process::timeout($timeout)->input($input)->quietly()->start(
            $this->command($name),
            function (string $type, string $output) use (&$received, &$errors): void {
                if ($type === 'out') {
                    $received .= $output;
                } else {
                    $errors = Str::substr($errors.$output, -2000);
                }
            },
        );

        try {
            do {
                $isRunning = $process->running();

                while (($end = strpos($received, "\n")) !== false) {
                    $message = json_decode(substr($received, 0, $end), true, flags: JSON_THROW_ON_ERROR);
                    $received = substr($received, $end + 1);

                    if (isset($message['end'])) {
                        return $message['end'];
                    }

                    $input->write($this->line($answer($message['call'], $message['arguments'])));
                }

                if (strlen($received) > self::LONGEST_LINE_BYTES) {
                    return ['error' => 'The program returned more than '.Number::fileSize(self::LONGEST_LINE_BYTES).' at once.'];
                }

                $process->ensureNotTimedOut();
                usleep(5000);
            } while ($isRunning);

            return $this->failure($process->wait()->exitCode(), $errors);
        } catch (ProcessTimedOutException) {
            return ['error' => "The program was stopped after {$timeout} seconds."];
        } finally {
            $input->close();
            // Docker can't remove a container while output it still sends waits to be read.
            $process->stop(0);
            $this->remove($name);
        }
    }

    /**
     * `timeout` ends a container that VERA could not, because its own process was killed.
     *
     * @return list<string>
     */
    private function command(string $name): array
    {
        $memory = config('agent.program_memory').'m';

        return [
            config('agent.docker_binary'), 'run', '--rm', '--interactive', '--name', $name, '--pull', 'never',
            '--network', 'none', '--read-only', '--tmpfs', '/tmp:size=64m,noexec,nosuid',
            '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges', '--security-opt', 'seccomp=builtin',
            '--memory', $memory, '--memory-swap', $memory,
            '--cpus', (string) config('agent.program_cpus'), '--pids-limit', (string) config('agent.program_processes'),
            '--log-driver', 'none',
            self::IMAGE, 'timeout', '--signal=KILL', (string) (config('agent.program_timeout') + 10), 'python', '/app/runner.py',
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
     * Ends whatever the program left running. Its container may already be gone.
     */
    private function remove(string $name): void
    {
        $result = Process::run([config('agent.docker_binary'), 'rm', '--force', $name]);

        if ($result->failed() && ! Str::contains($result->errorOutput(), ['No such container', 'already in progress'])) {
            Log::error("The container {$name} could not be removed: {$result->errorOutput()}");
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
