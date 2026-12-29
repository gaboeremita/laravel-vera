<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        foreach (['messages', 'subagents'] as $name) {
            Schema::table($name, function (Blueprint $table) {
                $table->json('retrieved_entries')->nullable();
            });
        }
    }

    public function down(): void
    {
        foreach (['messages', 'subagents'] as $name) {
            Schema::table($name, function (Blueprint $table) {
                $table->dropColumn('retrieved_entries');
            });
        }
    }
};
