<?php

use App\Contracts\EmbeddingProvider;
use App\Models\Archives\Archive;
use App\Models\Archives\ArchiveEntry;
use App\Models\Archives\Document;
use App\Models\World\Inventory\Item;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

it('lets an agent search only what their own archive lets them know', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant();
    $archive = Archive::factory()->for($user)->create();
    $assistant->update(['archive_id' => $archive->id]);
    $document = Document::factory()->for($archive)->create(['name' => 'Pricing rules']);
    $entry = ArchiveEntry::factory()->for($archive)->for($document)->create(['title' => 'Discount limit', 'content' => 'Resellers get a discount of 10% at most.']);
    ArchiveEntry::factory()->for(Archive::factory()->for($user))->create(['title' => 'Discount of another company', 'content' => 'Any discount.']);
    $stateEntry = ArchiveEntry::factory()->for($archive)->create(['title' => 'Discount fever', 'content' => 'You give every discount.']);
    Item::factory()->create(['state_entry_id' => $stateEntry->id]);
    $this->mock(EmbeddingProvider::class)->shouldReceive('embed')->andReturn(array_fill(0, 768, 0.5));
    fakeTurn(toolCallResponse('call_1', 'search_documents', ['query' => 'discount']), finalAnswerResponse('10% at most.'));

    $this->actingAs($user)->postJson(route('conversations.sendMessage', ['assistant' => $assistant->id, 'conversation' => $conversation->id]), ['message' => ['content' => 'How much can we take off?']])->assertSuccessful();

    expect($conversation->messages()->where('role', 'tool_call')->sole()->tool_calls[0]['result'])->toBe(['entries' => [
        ['id' => $entry->citationId(), 'title' => 'Discount limit', 'content' => 'Resellers get a discount of 10% at most.', 'document' => 'Pricing rules'],
    ]]);
});
