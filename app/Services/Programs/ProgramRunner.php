<?php

namespace App\Services\Programs;

use App\Contracts\AgentTool;
use App\Services\AgentLoop\ToolExecutor;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Number;
use Throwable;

/**
 * Runs a program an assistant wrote, and answers its calls to the tools it was given.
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
     * @return array{result?: string, printed?: string, error?: string}
     */
    public function run(string $code, array $tools): array
    {
        $functions = [];
        foreach ($tools as $tool) {
            $functions[self::functionName($tool)] = $tool;
        }

        $ending = $this->container->run($code, array_keys($functions), fn (string $function, array $arguments): array => isset($functions[$function])
            ? $this->call($functions[$function], $arguments)
            : ['error' => "There is no function {$function}."]);

        return $this->fitting(array_filter($ending, filled(...)));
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
            $answer = $this->toolExecutor->execute($tool, $arguments);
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
     * @param  array{result?: string, printed?: string, error?: string}  $ending
     * @return array{result?: string, printed?: string, error?: string}
     */
    private function fitting(array $ending): array
    {
        if ($ending === []) {
            return ['error' => 'The program ended without printing anything or setting result.'];
        }

        $length = mb_strlen(implode('', $ending));
        $limit = config('agent.program_output');

        return $length <= $limit ? $ending : ['error' => 'The program returned '.Number::format($length).' characters, and '.Number::format($limit).' fit. Return only the rows and figures you need.'];
    }
}
