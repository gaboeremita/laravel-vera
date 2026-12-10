<?php

namespace App\Models\Concerns;

trait HasNormalizedBlendshapes
{
    /**
     * The validation rules of the {expression, weight} pairs the UI sends.
     *
     * @return array<string, array<int, string>>
     */
    public static function blendshapeRules(string $field = 'vrm_blendshapes'): array
    {
        return [
            $field => ['sometimes', 'array'],
            "{$field}.*.expression" => ['required', 'string', 'max:100'],
            "{$field}.*.weight" => ['required', 'numeric', 'min:0', 'max:100'],
        ];
    }

    /**
     * Converts {expression, weight} pairs (weight as a 0-100 percentage
     * from the UI) into the 0.0-1.0 scale VRM's expressionManager expects.
     *
     * @param  array<int, array{expression: string, weight: float}>|null  $blendshapes
     * @return array<int, array{expression: string, weight: float}>|null
     */
    public static function normalizeBlendshapes(?array $blendshapes): ?array
    {
        if ($blendshapes === null) {
            return null;
        }

        return array_map(fn (array $b) => [
            'expression' => $b['expression'],
            'weight' => round($b['weight'] / 100, 4),
        ], $blendshapes);
    }
}
