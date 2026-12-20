<?php

namespace App\Jobs;

use App\Contracts\EmbeddingProvider;
use App\Models\Archives\ArchiveEntry;
use App\Models\Archives\Draft;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Log;

class EmbedArchiveEntry implements ShouldQueue
{
    use Dispatchable, Queueable;

    public int $tries = 3;

    public int $backoff = 10;

    public bool $deleteWhenMissingModels = true;

    public function __construct(
        public ArchiveEntry|Draft $entry,
    ) {}

    public function handle(EmbeddingProvider $provider): void
    {
        $embedding = $provider->embed($this->entry->embeddingText());
        $this->entry->update(compact('embedding'));
    }

    public function failed(\Throwable $exception): void
    {
        Log::error('Failed to embed archive entry', [
            'type' => $this->entry::class,
            'id' => $this->entry->id,
            'error' => $exception->getMessage(),
        ]);
    }
}
