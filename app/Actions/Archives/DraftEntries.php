<?php

namespace App\Actions\Archives;

use App\Jobs\EmbedArchiveEntry;
use App\Models\Archives\Archive;
use App\Models\Archives\Document;
use App\Prompts\Archives\DraftEntriesPrompt;
use App\Services\AgentLoop\Tools\Archives\DraftEntriesTool;
use App\Services\LlmProviders\LlmManager;
use Illuminate\Support\Facades\DB;
use RuntimeException;

class DraftEntries
{
    public function __construct(
        private readonly LlmManager $llmManager,
        private readonly DraftEntriesTool $tool,
    ) {}

    /**
     * Writes drafts from one part of a document, unless the document has left the run.
     *
     * @throws RuntimeException when the model gives no usable answer
     */
    public function handle(Document $document, string $run, int $part, string $text): void
    {
        if (Document::inRun($run)->whereKey($document->id)->doesntExist()) {
            return;
        }

        $entries = $this->ask($document->archive, new DraftEntriesPrompt($document->name, $text, $document->archive->tagNames()));

        DB::transaction(function () use ($document, $run, $part, $entries): void {
            if (Document::inRun($run)->lockForUpdate()->find($document->id) === null) {
                return;
            }

            foreach ($entries as $entry) {
                EmbedArchiveEntry::dispatch($document->drafts()->create(['part' => $part, ...$entry]))->afterCommit();
            }
        });
    }

    /**
     * @return list<array{title: string, content: string, keywords: list<string>, tags: list<string>, excerpt: string}>
     */
    private function ask(Archive $archive, DraftEntriesPrompt $prompt): array
    {
        $model = $archive->draftingModel ?? throw new RuntimeException('The model that drafts the entries of this archive no longer exists.');

        $response = $this->llmManager->forModel($model)->chat(
            messages: [['role' => 'user', 'content' => $prompt->text()]],
            tools: [['name' => $this->tool->name(), 'description' => $this->tool->description(), 'parameters' => $this->tool->parameters()]],
        );

        $calls = collect($response->toolCalls)->where('name', $this->tool->name());
        if ($calls->isEmpty()) {
            throw new RuntimeException('The model answered without giving any entries.');
        }

        return $calls->flatMap(fn ($call) => $this->tool->handle($call->arguments))->all();
    }
}
