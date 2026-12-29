<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('subagents', function (Blueprint $table) {
            $table->json('messages')->nullable();
            $table->unsignedInteger('extra_steps')->default(0);
            $table->string('limit_reached')->nullable();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('subagents', function (Blueprint $table) {
            $table->dropColumn(['messages', 'extra_steps', 'limit_reached']);
        });
    }
};
