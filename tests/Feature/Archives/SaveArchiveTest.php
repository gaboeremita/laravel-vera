<?php

use App\Actions\Archives\RetrieveArchiveEntries;
use App\Contracts\EmbeddingProvider;
use App\Jobs\EmbedArchiveEntry;
use App\Models\Archives\Archive;
use App\Models\Archives\Document;
use App\Models\Archives\Tag;
use App\Models\Assistants\Assistant;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Queue;

uses(RefreshDatabase::class);

beforeEach(function () {
    Queue::fake();
    $this->user = User::factory()->create();
    $this->actingAs($this->user);
});

it('creates an archive with its entries and tags', function () {
    $this->postJson(route('archives.store'), [
        'name' => 'Harbour',
        'description' => 'Everything about the harbour.',
        'entries' => [['title' => 'Lighthouse', 'content' => 'It is red.', 'keywords' => ['light'], 'tags' => ['places', 'sea']]],
    ])->assertSuccessful()->assertJsonPath('entries.0.title', 'Lighthouse');

    $entry = $this->user->archives()->sole()->entries()->sole();
    expect($entry)->content->toBe('It is red.')->keywords->toBe(['light'])
        ->and($entry->tags->pluck('name')->sort()->values()->all())->toBe(['places', 'sea'])
        ->and(Tag::pluck('user_id')->unique()->all())->toBe([$this->user->id]);
    Queue::assertPushed(EmbedArchiveEntry::class, 1);
});

it('deletes only the removed entries and embeds only the new and rewritten ones', function () {
    $archive = Archive::factory()->for($this->user)->create();
    [$kept, $rewritten, $removed, $addedElsewhere] = collect(['Kept', 'Rewritten', 'Removed', 'Added elsewhere'])->map(fn (string $title) => $archive->entries()->create(['title' => $title, 'content' => "{$title} text", 'keywords' => []]));
    $kept->tags()->attach(Tag::create(['name' => 'old', 'user_id' => $this->user->id]));

    $this->putJson(route('archives.update', ['archive' => $archive->id]), [
        'name' => 'Renamed',
        'description' => 'New description',
        'entries' => [
            ['id' => $kept->id, 'title' => 'Kept', 'content' => 'Kept text'],
            ['id' => $rewritten->id, 'title' => 'Rewritten', 'content' => 'Another text'],
            ['title' => 'Added', 'content' => 'Added text'],
        ],
        'removedEntryIds' => [$removed->id],
    ])->assertSuccessful()->assertJsonPath('name', 'Renamed')->assertJsonCount(4, 'entries');

    $this->assertModelMissing($removed);
    $this->assertModelExists($addedElsewhere);
    expect($kept->tags()->count())->toBe(0)
        ->and($rewritten->fresh()->content)->toBe('Another text');
    $embedded = Queue::pushed(EmbedArchiveEntry::class)->map(fn (EmbedArchiveEntry $job) => $job->entry->title)->sort()->values()->all();
    expect($embedded)->toBe(['Added', 'Rewritten']);
});

it('gives assistants as many entries as the archive says, five unless it is changed', function () {
    [$user, $assistant, $archive] = setUpAssistantWithArchive();
    $embedding = array_fill(0, 768, 0.5);
    $this->mock(EmbeddingProvider::class)->shouldReceive('embed')->andReturn($embedding);
    $archive->entries()->createMany(array_map(fn (int $number) => ['title' => "Entry {$number}", 'content' => 'Text', 'keywords' => [], 'embedding' => $embedding], range(1, 8)));
    $save = fn (int $limit) => $this->actingAs($user)->putJson(route('archives.update', ['archive' => $archive->id]), ['name' => 'Harbour', 'description' => 'Notes', 'retrievalLimit' => $limit, 'entries' => []]);
    $retrieved = fn () => app(RetrieveArchiveEntries::class)->handle($assistant->fresh(), 'Anything');

    expect($retrieved())->toHaveCount(5);
    $save(7)->assertSuccessful()->assertJsonPath('retrieval_limit', 7);
    expect($retrieved())->toHaveCount(7);
    $save(0)->assertUnprocessable()->assertJsonValidationErrors('retrievalLimit');
});

it('exports an archive as a Markdown file', function () {
    $archive = Archive::factory()->for($this->user)->create(['name' => 'Harbour Notes']);
    $archive->entries()->create(['title' => 'Lighthouse', 'content' => 'It is red.', 'keywords' => []]);

    $response = $this->get(route('archives.export', ['archive' => $archive->id]))->assertSuccessful()->assertDownload('harbour-notes.md');

    expect($response->streamedContent())->toContain('Lighthouse')->toContain('It is red.');
});

it('returns 404 for another user\'s archive', function () {
    $archive = Archive::factory()->create(['name' => 'Private']);

    $this->getJson(route('archives.show', ['archive' => $archive->id]))->assertNotFound();
    $this->getJson(route('archives.export', ['archive' => $archive->id]))->assertNotFound();
    $this->putJson(route('archives.update', ['archive' => $archive->id]), ['name' => 'Taken', 'description' => 'Taken', 'entries' => []])->assertNotFound();

    expect($archive->fresh()->name)->toBe('Private');
});

it('lists the archives with what they hold and the user\'s assistants on them', function () {
    [$user, $assistant, $archive] = setUpAssistantWithArchive();
    $archive->entries()->create(['title' => 'Lighthouse', 'content' => 'It is red.', 'keywords' => []]);
    Assistant::factory()->create(['archive_id' => $archive->id, 'name' => 'Of another user']);

    $this->actingAs($user)->getJson(route('archives.index'))->assertSuccessful()->assertExactJson([[
        'id' => $archive->id,
        'name' => $archive->name,
        'description' => $archive->description,
        'entryCount' => 1,
        'documentCount' => 0,
        'assistantNames' => [$assistant->name],
    ]]);
});

it('deletes an archive with its contents and leaves its assistants without one', function () {
    [$user, $assistant, $archive] = setUpAssistantWithArchive();
    $document = Document::factory()->for($archive)->create();

    $this->deleteJson(route('archives.destroy', ['archive' => $archive->id]))->assertNotFound();
    $this->actingAs($user)->deleteJson(route('archives.destroy', ['archive' => $archive->id]))->assertSuccessful();

    $this->assertModelMissing($archive);
    $this->assertModelMissing($document);
    expect($assistant->fresh()->archive_id)->toBeNull();
});
