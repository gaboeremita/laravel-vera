<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('assistant_mcp_server', function (Blueprint $table) {
            $table->string('remote_id')->nullable()->change();
            $table->text('token')->nullable()->change();
        });
    }

    public function down(): void
    {
        Schema::table('assistant_mcp_server', function (Blueprint $table) {
            $table->string('remote_id')->nullable(false)->change();
            $table->text('token')->nullable(false)->change();
        });
    }
};
