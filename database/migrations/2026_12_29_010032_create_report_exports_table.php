<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('report_exports', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('conversation_id')->constrained()->cascadeOnDelete();
            $table->foreignId('request_message_id')->unique()->constrained('messages')->cascadeOnDelete();
            $table->foreignId('report_message_id')->nullable()->constrained('messages')->cascadeOnDelete();
            $table->string('status');
            $table->string('disk');
            $table->text('title')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('report_exports');
    }
};
