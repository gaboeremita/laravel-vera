<?php

namespace App\Services\LlmProviders;

use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

/**
 * Reads the arguments of a tool call. GLM models write each one between
 * <arg_key> and <arg_value> tags, and when they miss a tag, their provider
 * leaves the arguments that follow inside the value of the one before.
 */
class ToolCallArguments
{
    private const string VALUE_END = '</arg_value>';

    private const string SWALLOWED_ARGUMENT = '~^\s*(?:<arg_key>)?([^<]+)</arg_key>\s*(?:<arg_value>)?(.*)$~s';

    /**
     * @return array<string, mixed>
     */
    public static function fromJson(string $json): array
    {
        $arguments = json_decode($json, associative: true) ?? [];
        $swallowed = [];

        foreach ($arguments as $name => $value) {
            $found = is_string($value) && str_contains($value, self::VALUE_END) ? self::swallowedIn(Str::after($value, self::VALUE_END)) : [];

            if ($found !== []) {
                $arguments[$name] = Str::before($value, self::VALUE_END);
                $swallowed += $found;
            }
        }

        if ($swallowed !== []) {
            Log::warning('[ToolCallArguments] Recovered arguments from a garbled tool call', ['arguments' => $json]);
        }

        return $arguments + $swallowed;
    }

    /**
     * @return array<string, mixed>
     */
    private static function swallowedIn(string $text): array
    {
        $arguments = [];

        foreach (explode(self::VALUE_END, $text) as $argument) {
            if (preg_match(self::SWALLOWED_ARGUMENT, $argument, $parts)) {
                $arguments += [Str::remove([' ', "\n", "\t"], $parts[1]) => self::value(trim($parts[2]))];
            }
        }

        return $arguments;
    }

    /**
     * A value comes as JSON or as plain text, sometimes after an equals sign.
     */
    private static function value(string $text): mixed
    {
        $text = Str::chopStart($text, '=');
        $value = json_decode($text, associative: true);

        return is_array($value) || is_bool($value) || is_string($value) ? $value : $text;
    }
}
