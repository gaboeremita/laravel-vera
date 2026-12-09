<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    private const TABLES = ['image_gen_providers', 'image_gen_models', 'video_gen_providers', 'video_gen_models'];

    public function up(): void
    {
        foreach (self::TABLES as $table) {
            // A plain ::text cast would keep the quotes around a JSON string.
            DB::statement("ALTER TABLE {$table} ALTER COLUMN prompt TYPE text USING prompt #>> '{}'");
        }
    }

    public function down(): void
    {
        foreach (self::TABLES as $table) {
            DB::statement("ALTER TABLE {$table} ALTER COLUMN prompt TYPE json USING to_json(prompt)");
        }
    }
};
