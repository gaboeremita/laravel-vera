<?php

namespace App\Actions\Assistants;

use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\DB;

class SavePickedNames
{
    /**
     * Makes what the user picked for an assistant, such as its tools or the
     * skills of an MCP server, exactly the ones named.
     *
     * @param  HasMany<*, *>  $picked  the rows that keep each pick by its name
     * @param  array<int, string>  $names
     */
    public function handle(HasMany $picked, array $names): void
    {
        DB::transaction(function () use ($picked, $names): void {
            (clone $picked)->whereNotIn('name', $names)->delete();
            $kept = (clone $picked)->pluck('name')->all();
            $picked->createMany(array_map(fn (string $name): array => ['name' => $name], array_values(array_diff($names, $kept))));
        });
    }
}
