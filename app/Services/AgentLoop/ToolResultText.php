<?php

namespace App\Services\AgentLoop;

use App\DTOs\DataTable;
use Illuminate\Support\Arr;

/**
 * Writes a tool's result for the model that reads it. The result itself is kept
 * whole, for charts and programs to load by its id, along with what the app records about it.
 */
class ToolResultText
{
    /**
     * @param  array<string, mixed>  $result
     */
    public static function of(array $result): string
    {
        $result = Arr::except($result, 'dataTrail');
        $table = isset($result['resultId'], $result['result']) ? DataTable::fromJson($result['result']) : null;

        if ($table !== null) {
            $result['result'] = $table->toText(config('agent.shown_table'));

            if ($table->about !== []) {
                $result['about'] = $table->about;
            }
        }

        return json_encode($result, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
    }
}
