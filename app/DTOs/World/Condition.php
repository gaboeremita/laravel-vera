<?php

namespace App\DTOs\World;

/**
 * A condition of a quest or an activity: a tree whose `all`, `any` and `not`
 * nodes group the leaves that each check one thing.
 */
class Condition
{
    /**
     * Every leaf with its path in the tree. Quest progress is saved under
     * these paths, so a leaf's path has to stay the same.
     *
     * @return list<array{path: string, kind: string, value: mixed}>
     */
    public static function leaves(mixed $condition, string $path = ''): array
    {
        if (! is_array($condition) || $condition === []) {
            return [];
        }

        $kind = array_key_first($condition);
        $value = $condition[$kind];

        return match ($kind) {
            'all', 'any' => collect(is_array($value) ? $value : [])->flatMap(fn (mixed $child, int|string $index) => self::leaves($child, "{$path}.{$kind}.{$index}"))->values()->all(),
            'not' => self::leaves($value, "{$path}.not"),
            default => [['path' => $path, 'kind' => $kind, 'value' => $value]],
        };
    }
}
