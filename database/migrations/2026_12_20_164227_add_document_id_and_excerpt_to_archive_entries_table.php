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
        Schema::table('archive_entries', function (Blueprint $table) {
            $table->foreignId('document_id')->nullable()->constrained()->nullOnDelete();
            $table->text('excerpt')->nullable();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('archive_entries', function (Blueprint $table) {
            $table->dropConstrainedForeignId('document_id');
            $table->dropColumn('excerpt');
        });
    }
};
