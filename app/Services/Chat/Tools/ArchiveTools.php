<?php

namespace App\Services\Chat\Tools;

use App\Actions\Archives\SearchArchiveEntries;
use App\Contracts\ToolProvider;
use App\DTOs\ChatTurnContext;
use App\Enums\AssistantMode;
use App\Models\Assistants\Assistant;
use App\Services\AgentLoop\Tools\Archives\SearchDocumentsTool;

/**
 * Lets an agent search the archive the user gave them.
 */
class ArchiveTools implements ToolProvider
{
    public function __construct(private readonly SearchArchiveEntries $searchArchiveEntries) {}

    public function tools(ChatTurnContext $turn): array
    {
        if ($turn->assistant->mode !== AssistantMode::Agent || ! $turn->supportsTools() || $turn->world() !== null) {
            return [];
        }

        return $this->forAssistant($turn->assistant);
    }

    /**
     * @return list<SearchDocumentsTool>
     */
    public function forAssistant(Assistant $assistant): array
    {
        return $assistant->archive === null ? [] : [new SearchDocumentsTool($this->searchArchiveEntries, $assistant->archive)];
    }
}
