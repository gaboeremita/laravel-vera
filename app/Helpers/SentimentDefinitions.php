<?php

namespace App\Helpers;

use Illuminate\Validation\Rule;

/**
 * The sentiments a world or an assistant defines: a list of names, each with
 * a description.
 */
class SentimentDefinitions
{
    /**
     * Each name becomes a key in the tool calls that change it, so it is a
     * plain word that never collides with the reason. renamedFrom names the
     * sentiment it was before.
     *
     * @return array<string, array<int, mixed>>
     */
    public static function rules(): array
    {
        return [
            'sentimentDefinitions' => ['sometimes', 'array', 'list', 'max:12'],
            'sentimentDefinitions.*' => ['array'],
            'sentimentDefinitions.*.name' => ['required', 'string', 'max:40', 'regex:/^[A-Za-z][A-Za-z0-9 _-]*$/', 'distinct:ignore_case', Rule::notIn(['reason'])],
            'sentimentDefinitions.*.description' => ['required', 'string', 'max:500'],
            'sentimentDefinitions.*.renamedFrom' => ['nullable', 'string'],
        ];
    }

    /**
     * The definitions as a world or an assistant stores them.
     *
     * @param  array<int, array{name: string, description: string}>  $definitions
     * @return array<int, array{name: string, description: string}>
     */
    public static function toStore(array $definitions): array
    {
        return array_map(fn (array $definition) => ['name' => trim($definition['name']), 'description' => trim($definition['description'])], array_values($definitions));
    }
}
