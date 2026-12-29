<?php

namespace App\Services\Programs;

use App\Contracts\AgentTool;
use App\Services\AgentLoop\ToolExecutor;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Number;
use Illuminate\Support\Str;
use InvalidArgumentException;
use Throwable;

/**
 * Runs the programs an assistant writes, and answers their calls to the tools
 * they were given. What one program defines stays for the next.
 */
class ProgramRunner
{
    public function __construct(
        private readonly PythonContainer $container,
        private readonly ToolExecutor $toolExecutor,
    ) {}

    /**
     * A mistake in the program comes back as its error, so the assistant can correct it.
     *
     * @param  AgentTool[]  $tools
     * @param  array<string, string>  $modules  code the program can import, by path
     * @return array{result?: string, printed?: string, error?: string, tables?: string, about?: list<array<string, mixed>>, requests?: list<array{function: string, arguments: array<string, mixed>, rows?: int, error?: string}>}
     */
    public function run(string $code, array $tools, array $modules = []): array
    {
        $functions = [];
        foreach ($tools as $tool) {
            $functions[self::functionName($tool)] = $tool;
        }

        $ending = $this->container->run($code, array_keys($functions), $modules, fn (string $function, array $arguments): array => isset($functions[$function])
            ? $this->call($functions[$function], $arguments)
            : ['error' => "There is no function {$function}."]);

        return $this->fitting(array_filter($ending, filled(...)));
    }

    /**
     * Whether what earlier programs defined is still there.
     */
    public function isRunning(): bool
    {
        return $this->container->isRunning();
    }

    /**
     * Forgets what earlier programs defined.
     */
    public function startOver(): void
    {
        $this->container->stop();
    }

    /**
     * The tool's name as Python can write it.
     */
    public static function functionName(AgentTool $tool): string
    {
        return preg_replace(['/\W/', '/^(?=\d)/'], '_', $tool->name());
    }

    /**
     * @param  array<string, mixed>  $arguments
     * @return array{result: string}|array{error: string}
     */
    private function call(AgentTool $tool, array $arguments): array
    {
        try {
            $answer = $this->toolExecutor->execute($tool, $this->argumentsFor($tool, $arguments));
        } catch (Throwable $e) {
            Log::warning('[ProgramRunner] Tool call failed', ['tool' => $tool->name(), 'error' => $e->getMessage()]);

            return ['error' => $e->getMessage()];
        }

        if (isset($answer['error'])) {
            return ['error' => $answer['error']];
        }

        return ['result' => is_string($answer['result'] ?? null) ? $answer['result'] : json_encode($answer, JSON_THROW_ON_ERROR)];
    }

    /**
     * The arguments by the names the tool gives them. Python reserves words such
     * as from, so a program writes that one as from_. A server can drop a name it
     * doesn't know and answer as if nothing was asked, so those are refused here.
     *
     * @param  array<string, mixed>  $arguments
     * @return array<string, mixed>
     */
    private function argumentsFor(AgentTool $tool, array $arguments): array
    {
        $schema = $tool->parameters();
        $known = (array) ($schema['properties'] ?? []);

        if ($known === [] || ($schema['additionalProperties'] ?? false) !== false) {
            return $arguments;
        }

        $named = [];
        foreach ($arguments as $name => $value) {
            $reserved = Str::chopEnd($name, '_');
            $isReserved = ! isset($known[$name]) && isset($known[$reserved]) && ! array_key_exists($reserved, $arguments);
            $named[$isReserved ? $reserved : $name] = $value;
        }

        $unknown = array_keys(array_diff_key($named, $known));

        return $unknown === [] ? $named : throw new InvalidArgumentException(
            self::functionName($tool).' has no argument '.implode(', ', $unknown).'. Its arguments are: '.implode(', ', array_keys($known)).'.'
        );
    }

    /**
     * Cuts what was printed to the part that fits. A result is left out whole, since part of it would be wrong.
     *
     * @param  array{result?: string, printed?: string, error?: string, tables?: string, about?: list<array<string, mixed>>, requests?: list<array<string, mixed>>}  $ending
     * @return array{result?: string, printed?: string, error?: string, tables?: string, about?: list<array<string, mixed>>, requests?: list<array<string, mixed>>}
     */
    private function fitting(array $ending): array
    {
        if (Arr::except($ending, ['about', 'requests']) === []) {
            return [...Arr::only($ending, 'requests'), 'error' => 'The program ended without printing anything, setting result or making a table.'];
        }

        $limit = config('agent.program_output');
        $printed = $ending['printed'] ?? '';
        $resultLength = mb_strlen($ending['result'] ?? '');

        if (mb_strlen($printed) > $limit) {
            $shown = Str::beforeLast(mb_substr($printed, 0, $limit), "\n");
            $ending['printed'] = $shown."\n[".Number::format(mb_strlen($printed) - mb_strlen($shown)).' more characters were cut. Everything the program defined is still there: print the part you still need.]';
        }

        return $resultLength <= $limit ? $ending : [
            ...Arr::except($ending, 'result'),
            'error' => 'result has '.Number::format($resultLength).' characters, and '.Number::format($limit).' fit. Set it to fewer rows or columns in your next program: everything this one defined is still there.',
        ];
    }
}
