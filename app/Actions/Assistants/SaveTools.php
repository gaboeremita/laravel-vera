<?php

namespace App\Actions\Assistants;

use App\Models\Assistants\Tool;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\DB;

class SaveTools
{
    /**
     * Makes the tools of an assistant, or of its connection to an MCP server,
     * exactly the ones named.
     *
     * @param  HasMany<Tool, *>  $tools
     * @param  array<int, string>  $names
     */
    public function handle(HasMany $tools, array $names): void
    {
        DB::transaction(function () use ($tools, $names): void {
            (clone $tools)->whereNotIn('name', $names)->delete();
            $kept = (clone $tools)->pluck('name')->all();
            $tools->createMany(array_map(fn (string $name): array => ['name' => $name], array_values(array_diff($names, $kept))));
        });
    }
}
